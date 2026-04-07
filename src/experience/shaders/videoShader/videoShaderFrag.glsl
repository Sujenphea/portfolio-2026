/* -------------------------------- textures -------------------------------- */
uniform sampler2D u_tCurr;
uniform sampler2D u_tNext;
uniform sampler2D u_tGrassTile;
uniform sampler2D u_tNoiseNormal;
uniform sampler2D u_tBrush;  // brush hair profile (grey.png)
uniform sampler2D u_tPaint;  // paint stroke pattern (paint.png)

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
#define BRUSH_AA(v) smoothstep(0.8, -0.8, v)

vec3 paintMask(vec2 uv, float progress) {
  // serpentine brush: strokes go L→R then R→L, connected by sine curves
  // uv.y=0 is top (painted first), uv.y=1 is bottom (painted last)
  float rows = 5.0;                      // number of stroke passes
  float row = uv.y * rows;               // continuous row position
  float rowIdx = floor(row);             // which row (0,1,2...)
  float rowFrac = fract(row);            // vertical position within row

  // horizontal direction alternates per row
  float x = mod(rowIdx, 2.0) == 0.0 ? uv.x : 1.0 - uv.x;

  // sine wave transition between rows: smooth S-curve at row boundaries
  // shifts x position near top/bottom of each row to connect strokes
  float sineBlend = smoothstep(0.0, 0.15, rowFrac) * smoothstep(1.0, 0.85, rowFrac);
  float nextX = mod(rowIdx + 1.0, 2.0) == 0.0 ? uv.x : 1.0 - uv.x;
  float connectX = mix(nextX, x, sineBlend);

  // the sweep field: each row is one full horizontal pass
  // row index provides the vertical stacking, connectX the horizontal progress
  float sweep = (rowIdx + connectX) / rows;

  // brush hair profile
  float bristle = texture2D(u_tBrush, vec2(sweep * 3.0, uv.x * 2.0)).r;

  // paint stroke pattern
  float paintTex = texture2D(u_tPaint, uv * 1.5 + 0.1).r;

  // combine
  float brushField = sweep - bristle * 0.12 - paintTex * 0.08;

  // threshold from progress
  // range: progress=0 → t=1.2 (above max brushField, nothing painted)
  //        progress=1 → t=-0.4 (below min brushField, fully painted)
  float t = (1.0 - progress) * 1.6 - 0.4;

  // crisp anti-aliased edges using fwidth
  float fw = fwidth(brushField);
  float paint  = BRUSH_AA((brushField - t) / max(fw, 0.001));
  float reveal = BRUSH_AA((brushField - (t + 0.12)) / max(fw, 0.001));
  float shadow = BRUSH_AA((brushField - (t - 0.08)) / max(fw, 0.001));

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

  // paint transition
  vec3 mask = paintMask(v_uv, u_progress);
  vec4 result = colorCurr;
  result.rgb *= 1.0 - mask.z * u_shadowStrength;
  result = mix(result, vec4(u_paintColor, 1.0), mask.x);
  result = mix(result, vec4(colorNext.rgb, colorNext.a), mask.y);

  gl_FragColor = result;
}
