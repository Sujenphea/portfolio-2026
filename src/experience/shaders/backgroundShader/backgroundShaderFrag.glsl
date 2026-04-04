precision highp float;

uniform vec2 u_resolution;

varying vec2 v_uv;

/* -------------------------------------------------------------------------- */
/*                                    noise                                   */
/* -------------------------------------------------------------------------- */
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
void main() {
  // base cream color
  vec3 baseColor = vec3(0.96, 0.94, 0.90);

  // tiny grid pattern
  float gridSize = 10.0;
  vec2 gridUV = v_uv * u_resolution / gridSize;
  vec2 gridCell = floor(gridUV);

  // noise per cell
  float noise = hash(gridCell) * 0.01;

  // grid lines - use smoothstep for antialiased lines
  vec2 gridFract = fract(gridUV);
  float lineWidth = 0.3;
  float gridLine = smoothstep(1.0 - lineWidth, 1.0, gridFract.x) + smoothstep(1.0 - lineWidth, 1.0, gridFract.y);
  gridLine = min(gridLine, 1.0);

  // combine: base color + noise variation + subtle grid lines
  vec3 color = baseColor - noise;
  color = mix(color, vec3(1.0), gridLine * 0.05); // darken slightly on grid lines

  gl_FragColor = vec4(color, 1.0);
}
