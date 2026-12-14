shader_type spatial;
render_mode unshaded, fog_disabled, depth_draw_never;

uniform float time;
uniform float wind;
uniform bool snow;

void vertex() {
    // Each pair of vertices starts at a shared position in a 26 m cube.
    float i = float(VERTEX_ID / 2 * 6);
    VERTEX.y -= time * (snow ? 1.2 : 15.0);
    VERTEX.x += snow ? 0.28*sin(i+time) : time*1.7;
    VERTEX.xy = mod(VERTEX.xy + 13.0, 26.0) - 13.0;
    if (VERTEX_ID % 2 != 0) {
        VERTEX.x -= snow ? 0.016 : (0.035 + 0.0017*mod(i,43.0))*wind;
        VERTEX.y += snow ? 0.026 : 0.13 + 0.007*mod(i,49.0);
    }
}

void fragment() {
    ALBEDO = vec3(0.79,0.87,0.95);
    ALPHA = snow ? 0.85 : 0.53;
}
