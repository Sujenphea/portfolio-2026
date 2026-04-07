varying vec2 v_uv;

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
void main() {
  // main
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);

  // set varyings
  v_uv = uv;
}