shader_type spatial;
render_mode unshaded, depth_draw_never;
uniform vec3 feet[4];
uniform float crest;
uniform float strength;
uniform float slope;
varying vec2 board;

void vertex() {
    board = VERTEX.xz;
    VERTEX.y -= slope * max(0.0, board.y-crest);
}

void fragment() {
    float shade = .39*(1.0-smoothstep(.32,1.0,length(board/vec2(.123,.161))));
    for (int i=0; i<4; i++) {
        float d = length((board-feet[i].xy)/vec2(.034,.041));
        shade = max(shade, feet[i].z*.58*(1.0-smoothstep(.16,1.0,d)));
    }
    ALBEDO = vec3(.027,.013,.007);
    ALPHA = shade*strength;
}
