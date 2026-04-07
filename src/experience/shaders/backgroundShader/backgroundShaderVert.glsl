precision highp float;

attribute vec3 position;
attribute vec2 uv;

varying vec2 v_uv;

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
void main() {
  // fullscreen quad in NDC
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);

  v_uv = uv;
}
