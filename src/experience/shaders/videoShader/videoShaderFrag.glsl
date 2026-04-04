uniform sampler2D u_tVideo;
uniform sampler2D u_tGrassTile;
uniform sampler2D u_tNoiseNormal;
uniform vec2 u_aspect;
uniform vec2 u_planeAspect;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_progress; // 0 = hidden, 1 = fully revealed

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
float paintMask(vec2 uv, float progress) {
  // diagonal gradient: 0 at top-left, 1 at bottom-right
  float diagonal = ((1.0 - uv.x) + (uv.y)) * 0.5;

  // stretch noise along the diagonal direction for brush-stroke shapes
  // rotate UV 45° so noise elongates along top-left → bottom-right
  vec2 rotUV = vec2(uv.x + uv.y, uv.y - uv.x) * 0.707;

  // chunky brush-dab noise — low frequency for rounded blob shapes
  float n1 = texture2D(u_tNoiseNormal, rotUV * 0.8 + 0.13).r;
  float n2 = texture2D(u_tNoiseNormal, rotUV * 1.6 + 0.57).g;
  // finer detail for edge breakup
  float n3 = texture2D(u_tNoiseNormal, uv * 4.0 + 0.91).b;

  // combine: chunky blobs + fine edge detail
  float noise = n1 * 0.45 + n2 * 0.35 + n3 * 0.2;

  // blend diagonal sweep with noise
  // high noise influence (0.4) creates chunky, organic brush edges
  float brushField = diagonal * 0.6 + noise * 0.4;

  // wide transition band for painterly softness
  float threshold = (1.0 - progress) * 1.4 - 0.2;
  float edge = 0.12; // wide = soft brush edge

  // progress=0: fully visible, progress=1: fully painted away
  return smoothstep(threshold - edge, threshold + edge, brushField);
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
void main() {
  vec2 uv = v_uv;

  // aspect ratios
  float planeAspect = u_planeAspect.x / u_planeAspect.y;
  float textureAspect = u_aspect.x / u_aspect.y;
  float ratio = textureAspect / planeAspect;
  if (ratio > 1.0) {
    // texture is wider than plane - crop sides
    float scale = 1.0 / ratio;
    uv.x = uv.x * scale + (1.0 - scale) * 0.5;
  } else if (ratio < 1.0) {
    // texture is taller than plane - crop top/bottom
    uv.y = uv.y * ratio + (1.0 - ratio) * 0.5;
  }

  // rough fabric texture effect
  float noiseScale = 1.0;
  float distortStrength = 0.4;
  float bumpStrength = 0.6;

  // animate distortion strength
  float animatedStrength = distortStrength * (0.85 + 0.15 * sin(u_time * 0.4));

  // slowly drifting noise UV
  vec2 noiseUV = v_uv * noiseScale + vec2(u_time * 0.008, u_time * 0.005);
  vec3 noiseNormal = texture2D(u_tNoiseNormal, noiseUV).rgb * 2.0 - 1.0;

  // texture effect - overlay difference for rough surface
  vec4 baseColor = texture2D(u_tVideo, uv);
  vec4 distortedColor = texture2D(u_tVideo, uv + noiseNormal.xy * animatedStrength);
  vec3 diff = abs(baseColor.rgb - distortedColor.rgb);
  vec4 color = vec4(baseColor.rgb + diff * bumpStrength, baseColor.a);

  // paint-on reveal mask
  float paint = paintMask(v_uv, u_progress);

  // grass edge masking
  float alpha = 1.0;
  float edgeWidth = 0.03;
  float tileRepeat = 32.0;

  vec4 dist = vec4(v_uv.y, 1.0 - v_uv.y, v_uv.x, 1.0 - v_uv.x);

  // early exit for non-edge pixels
  if (min(min(dist.x, dist.y), min(dist.z, dist.w)) < edgeWidth) {
    if (dist.x < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.x , dist.x * tileRepeat)).a;
    if (dist.y < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.x , dist.y * tileRepeat)).a;
    if (dist.z < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.y , dist.z * tileRepeat)).a;
    if (dist.w < edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.y , dist.w * tileRepeat)).a;

    // natural fade with softer curve
    float minDist = min(min(dist.x, dist.y), min(dist.z, dist.w));
    float fade = smoothstep(0.0, edgeWidth, minDist);
    alpha *= pow(fade, 0.5); // sqrt for softer falloff
  }

  // film grain
  float grain = (hash(v_uv * u_resolution + fract(u_time * 100.0)) - 0.5) * 0.06;
  color.rgb += grain;

  // warm color shift
  color.r += 0.02;
  color.b -= 0.01;

  gl_FragColor = vec4(color.rgb, color.a * alpha * paint);
}