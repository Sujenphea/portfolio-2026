/* -------------------------------- textures -------------------------------- */
uniform sampler2D u_tCurr;
uniform sampler2D u_tNext;
uniform sampler2D u_tGrassTile;
uniform sampler2D u_tNoiseNormal;

/* --------------------------------- layout --------------------------------- */
uniform vec2 u_aspectCurr;
uniform vec2 u_aspectNext;
uniform vec2 u_planeAspect;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_progress;

/* --------------------------------- config --------------------------------- */
uniform float u_edgeWidth;
uniform float u_edgeTileRepeat;
uniform vec3 u_edgeColor;
uniform float u_grainStrength;
uniform vec2 u_colorShift;
uniform vec3 u_paintColor;
uniform float u_shadowStrength;
uniform float u_distortStrength;
uniform float u_bumpStrength;
uniform float u_cornerRadius;
uniform float u_globalOpacity;

varying vec2 v_uv;

/* -------------------------------------------------------------------------- */
/*                                   helpers                                  */
/* -------------------------------------------------------------------------- */
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 aspectUV(vec2 uv, vec2 texAspect) {
  float ratio = (texAspect.x / texAspect.y) / (u_planeAspect.x / u_planeAspect.y);
  vec2 result = uv;
  if (ratio > 1.0) {
    float s = 1.0 / ratio;
    result.x = result.x * s + (1.0 - s) * 0.5;
  } else if (ratio < 1.0) {
    result.y = result.y * ratio + (1.0 - ratio) * 0.5;
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/*                               fabric texture                              */
/* -------------------------------------------------------------------------- */
vec4 sampleWithEffects(sampler2D tex, vec2 uv) {
  float strength = u_distortStrength * (0.85 + 0.15 * sin(u_time * 0.4));
  vec2 noiseUV = v_uv + vec2(u_time * 0.008, u_time * 0.005);
  vec3 n = texture2D(u_tNoiseNormal, noiseUV).rgb * 2.0 - 1.0;

  vec4 base = texture2D(tex, uv);
  vec4 distorted = texture2D(tex, uv + n.xy * strength);
  return vec4(base.rgb + abs(base.rgb - distorted.rgb) * u_bumpStrength, base.a);
}

/* -------------------------------------------------------------------------- */
/*                                  paint-on                                 */
/* -------------------------------------------------------------------------- */
/*                              procedural noise                             */
/* -------------------------------------------------------------------------- */
float noise2d(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f); // smoothstep interpolation
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p, int octaves) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    if (i >= octaves) break;
    value += amplitude * noise2d(p);
    p *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

/* -------------------------------------------------------------------------- */
/*                                  paint-on                                 */
/* -------------------------------------------------------------------------- */
vec3 paintMask(vec2 uv, float progress) {
  // rotate UV 45° so serpentine sweeps from top-left to bottom-right
  float diagCoord = ((1.0 - uv.x) + uv.y) * 0.5;    // 0 at top-left, 1 at bottom-right
  float perpCoord = ((1.0 - uv.x) - uv.y) * 0.5;   // perpendicular to diagonal

  // serpentine brush: strokes alternate along the perpendicular axis
  float rows = 5.0;
  float row = diagCoord * rows;
  float rowIdx = floor(row);
  float rowFrac = fract(row);

  // alternate direction per row along the perpendicular
  float x = mod(rowIdx, 2.0) == 0.0 ? perpCoord + 0.5 : 0.5 - perpCoord;

  // sine wave transitions between rows
  float sineBlend = smoothstep(0.0, 0.15, rowFrac) * smoothstep(1.0, 0.85, rowFrac);
  float nextX = mod(rowIdx + 1.0, 2.0) == 0.0 ? perpCoord + 0.5 : 0.5 - perpCoord;
  float connectX = mix(nextX, x, sineBlend);

  // sweep field: row stacking + horizontal progress
  float sweep = (rowIdx + connectX) / rows;

  // bristle streaks in local stroke coordinates
  // along = progress within stroke, across = position within row height
  float along = connectX;
  float across = rowFrac;

  // high freq across stroke (40x) = thin parallel bristle lines
  // low freq along stroke (3x) = bristles vary slowly along drag direction
  // rowIdx offset = each row gets a unique bristle pattern
  float bristle = fbm(vec2(along * 3.0, across * 40.0) + rowIdx * 7.0, 3) * 0.12;

  // coarse edge variation
  float edgeNoise = noise2d(uv * 8.0 + 1.3) * 0.06;

  float brushField = sweep - bristle - edgeNoise;

  // threshold from progress
  float t = (1.0 - progress) * 1.6 - 0.4;

  // smooth edges with fixed-width transitions (no fwidth dependency)
  float edge = 0.06;
  float paint  = smoothstep(t + edge, t - edge, brushField);
  float reveal = smoothstep(t + 0.12 + edge, t + 0.12 - edge, brushField);
  float shadow = smoothstep(t - 0.08 + edge, t - 0.08 - edge, brushField);

  return vec3(paint, reveal, shadow * (1.0 - paint));
}

/* -------------------------------------------------------------------------- */
/*                                    main                                   */
/* -------------------------------------------------------------------------- */
void main() {
  vec2 uvCurr = aspectUV(v_uv, u_aspectCurr);
  vec2 uvNext = aspectUV(v_uv, u_aspectNext);

  vec4 colorCurr = sampleWithEffects(u_tCurr, uvCurr);
  vec4 colorNext = sampleWithEffects(u_tNext, uvNext);

  // rounded corners
  float alpha = 1.0;
  if (u_cornerRadius > 0.0) {
    float aspect = u_planeAspect.x / u_planeAspect.y;
    vec2 p = abs(v_uv - 0.5) * 2.0;
    vec2 r = vec2(u_cornerRadius * 2.0, u_cornerRadius * 2.0 * aspect);
    float d = length(max(p - (1.0 - r), 0.0) / r);
    alpha *= 1.0 - smoothstep(0.95, 1.0, d);
  }

  // grass edge masking
  vec4 dist = vec4(v_uv.y, 1.0 - v_uv.y, v_uv.x, 1.0 - v_uv.x);
  float minDist = min(min(dist.x, dist.y), min(dist.z, dist.w));

  if (minDist < u_edgeWidth) {
    if (dist.x < u_edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.x, dist.x * u_edgeTileRepeat)).a;
    if (dist.y < u_edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.x, dist.y * u_edgeTileRepeat)).a;
    if (dist.z < u_edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.y, dist.z * u_edgeTileRepeat)).a;
    if (dist.w < u_edgeWidth) alpha *= texture2D(u_tGrassTile, vec2(v_uv.y, dist.w * u_edgeTileRepeat)).a;
  }

  // edge color tint
  float edgeTint = smoothstep(u_edgeWidth, 0.0, minDist);
  colorCurr.rgb = mix(colorCurr.rgb, u_edgeColor, edgeTint * alpha);
  colorNext.rgb = mix(colorNext.rgb, u_edgeColor, edgeTint * alpha);

  // film grain
  float grain = (hash(v_uv * u_resolution + fract(u_time * 100.0)) - 0.5) * u_grainStrength;
  colorCurr.rgb += grain;
  colorNext.rgb += grain;

  // color shift
  colorCurr.r += u_colorShift.x; colorCurr.b -= u_colorShift.y;
  colorNext.r += u_colorShift.x; colorNext.b -= u_colorShift.y;

  // apply alpha
  colorCurr.a *= alpha;
  colorNext.a *= alpha;

  // paint transition (masks are inverted: 1 = untouched, 0 = passed)
  // pixel lifecycle: curr → paint stroke → next
  vec3 mask = paintMask(v_uv, u_progress);
  vec4 result = colorCurr;
  result = mix(vec4(u_paintColor, 1.0), result, mask.x); // paint covers curr where brush has passed
  result = mix(colorNext, result, mask.y);                // next reveals behind paint edge

  result.a *= u_globalOpacity;
  gl_FragColor = result;
}
