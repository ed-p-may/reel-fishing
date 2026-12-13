"""Run with background Blender from the repo root. See context/TECH-STACK.md."""

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))


def export():
    # Keep editable components in the native scene. Consolidate the runtime
    # meshes by material, encoding hand-painted colours on the vertices.
    root = Path.cwd()
    models = [obj for obj in bpy.context.scene.objects if obj.parent is None]
    for i, obj in enumerate(models):
        obj.location.x = 18 * i
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Relics.blend"), compress=True)
    lit = {"ffca57", "63ffec", "ffdb48", "ffa823", "ff235d", "20ffbc", "56bfff",
           "fff5ae", "ff4233", "ffac25", "79ffdc", "a3dfff"}
    stone = bpy.data.materials.new("Patina")
    glow = bpy.data.materials.new("Glimmer")
    for obj in models:
        obj.location.x = 0
        parts = list(obj.children)
        bpy.ops.object.select_all(action="DESELECT")
        for part in parts:
            part.select_set(True)
            data = part.data
            base = data.materials[0]
            crystal = part.name.startswith("Quartz")
            luminous = crystal or base.name in lit
            data.materials[0] = glow if luminous else stone
            tint = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
            data.color_attributes.active_color = tint
            for v in data.vertices:
                k = 1 if luminous else (0.84 + 0.16 * v.normal.z) * min(1, max(0.36, 0.48 + v.co.z))
                if crystal:
                    # The four rings run from buried root to polished tip.
                    k = (.074, .48, .84, 1.0)[v.index // 6] * (.87 + .13 * (v.index % 2))
                if obj.name == "Lid":
                    k = 0.93
                tint.data[v.index].color = (*(k * a for a in base.diffuse_color[:3]), 1)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        parts[0].name = obj.name + "Body"
        print(obj.name, len(parts[0].data.loop_triangles), "triangles")
    bpy.ops.export_scene.gltf(
        filepath=str(root / "data/relics.glb"), export_format="GLB",
        export_vertex_color="ACTIVE", export_all_vertex_colors=True,
        export_yup=True, export_animations=False,
    )


if __name__ == "__main__":
    import ice
    import grotto
    import pirate

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    grotto.build()
    pirate.build()
    ice.build()
    export()
