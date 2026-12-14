shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
uniform float opacity;
uniform float beat;

void vertex() {
    float tail = max(0.0, 1.2 - VERTEX.x);
    VERTEX.z += .034 * tail * tail * sin(beat - .72 * tail);
}

// Depth-tested between the dive pass and the bubbles. Never resolve detail
// or let even the trailing fin appear in the middle of the screen.
void fragment() {
    float edge = smoothstep(.14, .32, abs(SCREEN_UV.x - .5));
    float haze = 1.0 - smoothstep(19.0, 33.0, length(VERTEX));
    ALBEDO = vec3(0.0);
    ALPHA = .235 * COLOR.a * opacity * edge * haze;
}
