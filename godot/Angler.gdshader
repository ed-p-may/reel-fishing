shader_type spatial;
render_mode ambient_light_disabled, cull_disabled;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform vec4 albedo_tint : source_color = vec4(1.0);
uniform vec4 lit_tint : source_color = vec4(1.04, 1.01, 0.96, 1.0);
uniform vec4 shadow_tint : source_color = vec4(0.62, 0.64, 0.74, 1.0);

uniform float shadow_threshold : hint_range(-0.5, 0.8) = 0.16;
uniform float shadow_softness : hint_range(0.005, 0.35) = 0.06;
uniform float mid_gradient : hint_range(0.0, 0.35) = 0.10;

uniform vec4 rim_color : source_color = vec4(1.0, 0.93, 0.72, 1.0);
uniform float rim_strength : hint_range(0.0, 2.0) = 0.55;
uniform float rim_threshold : hint_range(0.1, 0.95) = 0.56;
uniform float rim_softness : hint_range(0.01, 0.3) = 0.08;
uniform float rim_light_bias : hint_range(-0.5, 0.5) = 0.12;

uniform float spec_strength : hint_range(0.0, 2.0) = 0.0;
uniform float spec_threshold : hint_range(0.5, 0.995) = 0.92;
uniform float spec_softness : hint_range(0.005, 0.15) = 0.025;
uniform vec4 spec_color : source_color = vec4(1.0, 0.96, 0.86, 1.0);

uniform float unshaded_mix : hint_range(0.0, 1.0) = 0.0;
uniform float alpha_scissor : hint_range(0.0, 1.0) = 0.0;

uniform vec3 sky_bounce_color : source_color = vec3(0.55, 0.72, 0.92);
uniform float sky_bounce_strength : hint_range(0.0, 0.6) = 0.14;
uniform float shadow_lift : hint_range(0.0, 0.25) = 0.0;
uniform float diffuse_gain : hint_range(0.1, 1.2) = 0.48;
uniform float night_fill : hint_range(0.0, 0.2) = 0.0;
uniform float spec_gain : hint_range(0.05, 1.0) = 0.24;

// Driven live from Stockbridge Bowl's sun/weather state and swim immersion.
uniform float day_level : hint_range(0.0, 1.0) = 1.0;
uniform float cloud_cover : hint_range(0.0, 1.0) = 0.25;
uniform float wet_amount : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec4 tex = texture(albedo_tex, UV) * albedo_tint;
	if (alpha_scissor > 0.0 && tex.a < alpha_scissor) {
		discard;
	}
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
	ALBEDO = tex.rgb * mix(1.0, 0.55, wet_amount);
}

void light() {
	float ndotl = dot(NORMAL, LIGHT);
	// Suppress grazing self-shadow map acne on cloth folds and fade hard cast shadows under overcast skies.
	float atten = mix(ATTENUATION, 1.0, cloud_cover * 0.85);
	atten = mix(1.0, atten, smoothstep(0.08, 0.35, ndotl));
	float lit_raw = clamp(ndotl, 0.0, 1.0) * atten;
	float soft = mix(shadow_softness, shadow_softness + 0.16, cloud_cover);
	float band = smoothstep(shadow_threshold - soft, shadow_threshold + soft, lit_raw);
	float mid = smoothstep(shadow_threshold, 0.95, lit_raw) * mid_gradient;

	vec3 world_n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	float up_fac = clamp(world_n.y * 0.5 + 0.5, 0.0, 1.0);

	vec3 sh_tint = mix(shadow_tint.rgb, vec3(0.82, 0.84, 0.89), cloud_cover * 0.45);
	vec3 sky_col = mix(vec3(0.28, 0.38, 0.56), sky_bounce_color, day_level);
	vec3 shadow_col = ALBEDO * sh_tint + ALBEDO * sky_col * sky_bounce_strength * up_fac + sky_col * shadow_lift * day_level;
	vec3 lit_col = ALBEDO * lit_tint.rgb * (1.0 + mid);
	vec3 base_col = mix(shadow_col, lit_col, band);
	base_col = mix(base_col, ALBEDO * 1.02, unshaded_mix);

	float fresnel = 1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	float sun_gate = smoothstep(-0.10 + rim_light_bias, 0.50 + rim_light_bias, ndotl) * clamp(ATTENUATION + 0.20, 0.0, 1.0);
	float rim = smoothstep(rim_threshold - rim_softness, rim_threshold + rim_softness, fresnel) * sun_gate;
	float rim_eff = rim_strength * mix(1.0, 0.30, cloud_cover) * mix(0.28, 1.0, day_level);
	vec3 rim_tint = mix(vec3(0.62, 0.74, 0.94), rim_color.rgb, day_level);

	vec3 half_v = normalize(LIGHT + VIEW);
	float ndoth = clamp(dot(NORMAL, half_v), 0.0, 1.0);
	float spec_eff = mix(spec_strength, max(spec_strength, 0.32), wet_amount);
	float spec = smoothstep(spec_threshold - spec_softness, spec_threshold + spec_softness, ndoth) * band * spec_eff;

	// Ambient hemisphere fill keeps overcast daylight and moonlit night balanced with the lake shaders.
	vec3 amb_sky = mix(vec3(0.11, 0.15, 0.23), vec3(0.45, 0.52, 0.60), day_level);
	float amb_w = LIGHT_IS_DIRECTIONAL ? mix(0.32, 0.96, cloud_cover) * mix(0.55, 1.0, day_level) : 0.0;
	vec3 amb_fill = ALBEDO * amb_sky * amb_w * (0.72 + 0.28 * up_fac);
	if (LIGHT_IS_DIRECTIONAL) {
		amb_fill += ALBEDO * vec3(0.78, 0.88, 1.0) * night_fill * (1.0 - day_level);
	}

	DIFFUSE_LIGHT += base_col * LIGHT_COLOR * diffuse_gain + amb_fill;
	SPECULAR_LIGHT += (rim * rim_eff * rim_tint + spec * spec_color.rgb) * (LIGHT_COLOR * spec_gain);
}
