uniform sampler2D u_tCurr;
uniform sampler2D u_tNext;
uniform sampler2D u_tGrassTile;
uniform sampler2D u_tNoiseNormal;
uniform vec2 u_aspectCurr;
uniform vec2 u_aspectNext;
uniform vec2 u_planeAspect;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_progress; // 0 = show u_tCurr, 1 = show u_tNext

varying vec2 v_uv;

/* -------------------------------------------------------------------------- */
/*                                    noise                                   */
/* -------------------------------------------------------------------------- */
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

/* -------------------------------------------------------------------------- */
/*                                  paint-on                                  */
/* -------------------------------------------------------------------------- */
// Returns vec3: x = paint coverage, y = next reveal, z = shadow
vec3 paintMask(vec2 uv, float progress) {
  // diagonal gradient: 0 at top-left, 1 at bottom-right
  float diagonal = ((1.0 - uv.x) + (uv.y)) * 0.5;

  // stretch noise along the diagonal direction for brush-stroke shapes
  vec2 rotUV = vec2(uv.x + uv.y, uv.y - uv.x) * 0.707;

  // chunky brush-dab noise — low frequency for rounded blob shapes
  float n1 = texture2D(u_tNoiseNormal, rotUV * 0.8 + 0.13).r;
  float n2 = texture2D(u_tNoiseNormal, rotUV * 1.6 + 0.57).g;
  // finer detail for edge breakup
  float n3 = texture2D(u_tNoiseNormal, uv * 4.0 + 0.91).b;

  // combine: chunky blobs + fine edge detail
  float noise = n1 * 0.45 + n2 * 0.35 + n3 * 0.2;

  // blend diagonal sweep with noise
  float brushField = diagonal * 0.6 + noise * 0.4;

  // two thresholds: paint leads, next reveals behind it
  float paintOffset = 0.15; // how far ahead the paint is vs the reveal
  float edge = 0.10;

  float t = (1.0 - progress) * 1.4 - 0.2;

  // shadow: runs ahead of paint, soft dark edge
  float shadowOffset = -0.10; // ahead of paint (lower threshold = further along sweep)
  float shadowEdge = 0.12;
  float shadow = smoothstep((t + shadowOffset) - shadowEdge, (t + shadowOffset) + shadowEdge, brushField);

  // paint coverage: leading edge of opaque brush stroke
  float paint = smoothstep(t - edge, t + edge, brushField);
  // next reveal: trails behind the paint edge
  float reveal = smoothstep((t + paintOffset) - edge, (t + paintOffset) + edge, brushField);

  // shadow only visible where paint hasn't covered yet
  shadow = shadow * (1.0 - paint);

  return vec3(paint, reveal, shadow);
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
/* -------------------------------------------------------------------------- */
/*                              aspect-correct UV                             */
/* -------------------------------------------------------------------------- */
vec2 aspectUV(vec2 uv, vec2 texAspect) {
  float planeAspect = u_planeAspect.x / u_planeAspect.y;
  float textureAspect = texAspect.x / texAspect.y;
  float ratio = textureAspect / planeAspect;
  vec2 result = uv;
  if (ratio > 1.0) {
    float scale = 1.0 / ratio;
    result.x = result.x * scale + (1.0 - scale) * 0.5;
  } else if (ratio < 1.0) {
    result.y = result.y * ratio + (1.0 - ratio) * 0.5;
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/*                              texture sampling                              */
/* -------------------------------------------------------------------------- */
vec4 sampleWithEffects(sampler2D tex, vec2 uv) {
  float noiseScale = 1.0;
  float distortStrength = 0.4;
  float bumpStrength = 0.6;

  float animatedStrength = distortStrength * (0.85 + 0.15 * sin(u_time * 0.4));

  vec2 noiseUV = v_uv * noiseScale + vec2(u_time * 0.008, u_time * 0.005);
  vec3 noiseNormal = texture2D(u_tNoiseNormal, noiseUV).rgb * 2.0 - 1.0;

  vec4 baseColor = texture2D(tex, uv);
  vec4 distortedColor = texture2D(tex, uv + noiseNormal.xy * animatedStrength);
  vec3 diff = abs(baseColor.rgb - distortedColor.rgb);
  return vec4(baseColor.rgb + diff * bumpStrength, baseColor.a);
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
void main() {
  // sample both textures with aspect-correct UVs
  vec2 uvCurr = aspectUV(v_uv, u_aspectCurr);
  vec2 uvNext = aspectUV(v_uv, u_aspectNext);

  vec4 colorCurr = sampleWithEffects(u_tCurr, uvCurr);
  vec4 colorNext = sampleWithEffects(u_tNext, uvNext);

  // grass edge masking (applied to both textures)
  float alpha = 1.0;
  float edgeWidth = 0.03;
  float tileRepeat = 32.0;

  vec4 dist = vec4(v_uv.y, 1.0 - v_uv.y, v_uv.x, 1.0 - v_uv.x);

  if (min(min(dist.x, dist.y), min(dist.z, dist.w)) < edgeWidth) {
    if (dist.x < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.x , dist.x * tileRepeat)).a;
    if (dist.y < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.x , dist.y * tileRepeat)).a;
    if (dist.z < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.y , dist.z * tileRepeat)).a;
    if (dist.w < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.y , dist.w * tileRepeat)).a;

    float minDist = min(min(dist.x, dist.y), min(dist.z, dist.w));
    float fade = smoothstep(0.0, edgeWidth, minDist);
    alpha *= pow(fade, 0.5);
  }

  // film grain
  float grain = (hash(v_uv * u_resolution + fract(u_time * 100.0)) - 0.5) * 0.06;
  colorCurr.rgb += grain;
  colorNext.rgb += grain;

  // warm color shift
  colorCurr.r += 0.02; colorCurr.b -= 0.01;
  colorNext.r += 0.02; colorNext.b -= 0.01;

  // apply edge masking to both textures
  colorCurr.a *= alpha;
  colorNext.a *= alpha;

  // paint mask: x = paint coverage, y = next reveal, z = shadow
  vec3 mask = paintMask(v_uv, u_progress);
  vec3 paintColor = vec3(0.97, 0.95, 0.91); // warm off-white brush stroke

  // layer: curr → shadow → opaque paint → next revealed through paint
  vec4 result = colorCurr;
  // shadow ahead of paint (darkens curr)
  result.rgb *= 1.0 - mask.z * 0.35;
  // paint over curr (opaque, covers grain + edges)
  result = mix(result, vec4(paintColor, 1.0), mask.x);
  // reveal next through the paint
  result = mix(result, vec4(colorNext.rgb, colorNext.a), mask.y);

  gl_FragColor = result;
}