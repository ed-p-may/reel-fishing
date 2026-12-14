shader_type spatial;
render_mode cull_disabled;

uniform sampler2D ash : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform bool wood;
uniform bool decking;
uniform bool carpet;
uniform float wet_roughness;
varying vec2 floor_point;
void vertex() {
    floor_point = VERTEX.xz;
}
uniform float dry_roughness;
uniform float metal;
uniform float wet_tint;
uniform bool wet;

void fragment() {
    vec3 n = FRONT_FACING ? NORMAL : -NORMAL;
    vec3 tint = COLOR.rgb;
    float polish = wet ? wet_roughness : dry_roughness;
    if (carpet) {
        vec3 cell = fract(floor(floor_point.xyx * 166.0) * vec3(0.1031,0.1030,0.0973));
        cell += dot(cell, cell.yzx + 33.33);
        float pile = fract((cell.x + cell.y) * cell.z);
        float fade = 1.0-smoothstep(0.009,0.024,length(fwidth(floor_point)));
        tint *= 1.0 + (pile-0.5)*0.39*fade;
        tint *= 0.875 + 0.125*smoothstep(0.06,0.39,abs(floor_point.x+0.125*sin(6.1*floor_point.y)));
    }
    if (wood) {
        // The GLB UVs specify one repeat per 450 mm along the member.
        vec2 p = vec2(UV.x, 1.0-UV.y);
        vec2 uv = 1.0 - abs(mod(p, 2.0) - 1.0);
        float grain = textureGrad(ash, uv, dFdx(p), dFdy(p)).g;
        tint *= decking ? vec3(1.1,0.96,0.87) * clamp(0.315+2.3*(grain-0.27),0.14,0.53)
            : vec3(0.32, 0.195, 0.103) * clamp(1.0 + 3.1*(grain-0.27), 0.38, 1.65);
        // Height derivatives work on both the hull and the moving oars
        // without importing tangent arrays for the rest of the fleet.
        vec3 dx = dFdx(VERTEX), dy = dFdy(VERTEX);
        vec3 u = cross(dy, n), v = cross(n, dx);
        float det = dot(dx, u);
        vec3 grad = (dFdx(grain)*u + dFdy(grain)*v) * sign(det);
        n = normalize(n - 0.0028 * grad / max(0.0000001, abs(det)));
    }
    NORMAL = n;
    ALBEDO = tint * (wet ? wet_tint : 1.0);
    METALLIC = metal;
    ROUGHNESS = polish;
    SPECULAR = wood ? 0.24 : 0.44;

    // The lake has no sky cubemap. Add the narrow shoreline glint to
    // the clear coat and let the scene lights supply the direct highlight.
    float elevation = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, n), 0.0)).y;
    float rim = pow(1.0 - clamp(dot(n, VIEW), 0.0, 1.0), 4.0);
    float horizon = 1.0 - smoothstep(0.0, 0.095, abs(elevation - 0.08));
    vec3 sky = mix(vec3(0.012,0.021,0.023), vec3(0.24,0.32,0.4), smoothstep(0.04,0.23,elevation));
    EMISSION = (carpet ? 0.0 : 1.0) * (sky * (0.04 + 0.41 * rim) + horizon * 0.075) *
        (wood ? vec3(0.58,0.32,0.14) * smoothstep(0.14,0.9,COLOR.r) : clamp(6.0*tint,0.06,1.0));
}
