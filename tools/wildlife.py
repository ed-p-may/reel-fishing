"""Articulated lake visitors. Blender metres, +Y forward. Run from the repo root."""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_parts import group  # noqa: E402
from chickadee import chickadee  # noqa: E402
from dragonfly import dragonfly  # noqa: E402
from kayak_otter import kayak_otter  # noqa: E402
from minnow import minnow  # noqa: E402
from monarch import monarch  # noqa: E402
from pier_turtle import pier_turtle  # noqa: E402
from raccoon import raccoon  # noqa: E402

joints = []


def joint(name, pivot=(0, 0, 0)):
    """Keep editable components and assign a pivot to each joined moving part."""
    joints.append((group(name), Vector(pivot)))


def export():
    root = Path.cwd()
    models = {}
    for obj, pivot in joints:
        if obj.name in ("Monarch", "Raccoon", "Otter", "Minnow", "Chickadee", "Dragonfly", "Turtle"):
            model = obj
            model.location.x = len(models) * 1.5
        else:
            obj.parent = model
        models[obj] = pivot
    # Each skinned visitor needs its own root and a separate armature.
    skinned = {
        "Raccoon": (raccoon, "Silver Birch"),
        "Chickadee": (chickadee, "Birch"),
        "Otter": (kayak_otter, "Silver Throat"),
        "Turtle": (pier_turtle, "Copperleaf"),
    }
    for name, (make, material) in skinned.items():
        rig = make().build(bpy.data.materials.new(material))
        rig.parent = bpy.data.objects[name]
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Wildlife.blend"), compress=True)
    finish = bpy.data.materials.new("Plumage")
    for obj, pivot in models.items():
        if obj.name in skinned:
            obj.location = pivot
            continue
        bpy.ops.object.select_all(action="DESELECT")
        parts = [p for p in obj.children if p.type == "MESH"]
        for part in parts:
            part.select_set(True)
            data = part.data
            tint = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
            data.color_attributes.active_color = tint
            paint = data.materials[0].diffuse_color[:3]
            for v in data.vertices:
                v.co -= pivot
                k = 0.87 + 0.13 * v.normal.z
                tint.data[v.index].color = (*(k * c for c in paint), 1)
            data.materials[0] = finish
        obj.location = pivot
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        parts[0].name = obj.name + "Mesh"
    bpy.ops.export_scene.gltf(
        filepath=str(root / "data/wildlife.glb"),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=True,
        export_yup=True,
        export_animations=False,
    )


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    monarch(joint)
    joint("Raccoon")
    joint("Otter")
    joint("Minnow")
    minnow()
    joint("Chickadee")
    dragonfly(joint)
    joint("Turtle")
    export()
