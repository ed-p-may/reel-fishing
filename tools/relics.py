"""Run with background Blender from the repo root. See context/TECH-STACK.md."""

import sys
from math import sin
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))


def export():
    from ice import finish
    from grotto import bark_uv, crystal_faces, surface
    from pirate import chest_finish, grain, ship_finish

    # Keep editable components in the native scene. Consolidate the runtime
    # meshes by material, encoding hand-painted colours on the vertices.
    root = Path.cwd()
    models = [obj for obj in bpy.context.scene.objects if obj.parent is None]
    for i, obj in enumerate(models):
        obj.location.x = 18 * i
        if obj.name == 'Rootwood':
            for part in obj.children:
                if part.name.startswith(('Root', 'Snag')):
                    bark_uv(part)
        if obj.name in ('Grotto', 'Icefall'):
            for part in obj.children:
                if part.name.startswith('Quartz'):
                    crystal_faces(part)
        if obj.name in ('Treasure', 'Lid'):
            for index, part in enumerate(obj.children):
                if chest_finish(part.name, part.data.materials[0].name) == 'Lacquer':
                    grain(part, index)
        if obj.name == 'Wreck':
            for index, part in enumerate(obj.children):
                if ship_finish(part.name, part.data.materials[0].name) == 'Timber':
                    grain(part, index)
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Relics.blend"), compress=True)
    lit = {"ffca57", "63ffec", "ffdb48", "ffa823", "ff235d", "20ffbc", "56bfff",
           "fff5ae", "ff4233", "ffac25", "79ffdc", "a3dfff"}
    stone = bpy.data.materials.new("Patina")
    glow = bpy.data.materials.new("Glimmer")
    finishes = {name: bpy.data.materials.new(name) for name in
                ("Glaze", "Enamel", "Rubber", "Alloy", "Glazing", "Cowl", "AutoGlass", "Badge", "Coachwork", "Brightwork", "Moulding", "Pewter", "Tread",
                 "Timber", "Canvas", "Bronze", "CabinGlass", "Lamplight", "Sediment",
                 "Gilt", "Lacquer", "Doubloons", "Shadow", "Jewel", "GneissRock", "Prism", "RootBark", "Fungus")}
    for obj in models:
        obj.location.x = 0
        parts = list(obj.children)
        ledges = surface(parts, ("Gneiss", "Talus")) if obj.name == "Rootwood" else None
        shelves = surface(parts, ("Cap",)) if ledges else None
        bpy.ops.object.select_all(action="DESELECT")
        for part in parts:
            part.select_set(True)
            data = part.data
            base = data.materials[0]
            crystal = part.name.startswith("Quartz")
            luminous = crystal or base.name in lit
            if crystal and obj.name == "Icefall":
                # Constant per point. Pass the seed and growth direction
                # through the same vertex colours used by the other finds.
                tip = data.vertices[18].co
                ice = (.5+.5*sin(4.3*tip.x+7.1*tip.y+5.3*tip.z),
                       float(tip.z < data.vertices[0].co.z), 0.)
            data.materials[0] = glow if luminous else stone
            if obj.name == "Rootwood":
                if part.name.startswith(("Root", "Snag")):
                    data.materials[0] = finishes["RootBark"]
                elif part.name.startswith("Cap"):
                    data.materials[0] = finishes["Fungus"]
            if obj.name in ("Grotto", "Rootwood", "Icefall"):
                if crystal:
                    data.materials[0] = finishes["Prism"]
                elif part.name.startswith(("Gneiss", "Talus")):
                    data.materials[0] = finishes["GneissRock"]
            if obj.name in ("Treasure", "Lid", "Wreck"):
                lookup = ship_finish if obj.name == "Wreck" else chest_finish
                name = lookup(part.name, base.name)
                if name:
                    data.materials[0] = finishes[name]
            if obj.name in ("Sled", "Bronco", "Quad") and not luminous:
                name = finish(part.name, base.name)
                if obj.name == "Bronco" and name == "Glazing":
                    name = "AutoGlass"
                if obj.name == "Quad":
                    name = {"Enamel": "Moulding", "Alloy": "Pewter"}.get(name, name)
                    if part.name.startswith(("Balloon tyre", "Chevron tread", "Wheel", "Stripe")):
                        name = "Tread" if base.name in {"252b34", "101c26"} else "Pewter"
                if name:
                    data.materials[0] = finishes[name]
            if obj.name in ("Toilet", "Booth", "Gnome", "Diver"):
                earthy = part.name.startswith(("Mud", "Boulder"))
                data.materials[0] = stone if earthy else finishes["Glaze"]
            tint = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
            data.color_attributes.active_color = tint
            for v in data.vertices:
                k = 1 if luminous else (0.84 + 0.16 * v.normal.z) * min(1, max(0.36, 0.48 + v.co.z))
                if ledges and part.name.startswith(("Root","Snag")):
                    distance = ledges.find_nearest(v.co)[3]
                    k *= .077+.923*min(1., distance/.31)**1.6
                    if part.name.startswith("Root plate"):
                        k *= .58 if v.index < 9*19 else 1.06
                    if v.co.z < 1.5:
                        gap = shelves.find_nearest(v.co)[3]
                        k *= .042+.958*min(1.,gap/.154)**2
                if ledges and part.name.startswith("Cap"):
                    ring = v.index // 48
                    k *= (.029,.17,.76,.85,.48,.69,.4,.24)[ring]
                    if ring in (1,2,3) and (v.index//2)%2:
                        k *= .14 if ring < 3 else .54
                if part.name.startswith("Pondweed") and obj.name == "Wreck":
                    k *= min(.84, .25+v.index/22)
                if part.name.startswith("Sediment"):
                    k = (.04, .13, .54, .42, .34)[v.index % 5]
                if part.name.startswith("Barrel"):
                    k *= (.33, .69, .82, .89)[v.index // 12]
                if part.name.startswith("Shredded canvas"):
                    x, y, z = v.co
                    fold = .5 + .5*sin(6.2*x+1.6*z+.6*y+1.1*sin(z*2.3+x*.8))
                    k = (.49+.49*fold) * (.78 if v.index >= 104 else 1)
                if crystal:
                    # The four rings run from buried root to polished tip.
                    k = (.074, .48, .84, 1.0)[v.index // 6] * (.87 + .13 * (v.index % 2))
                if obj.name == "Treasure" and v.co.z < .2:
                    k *= .28+3.6*max(0,v.co.z)
                if obj.name == "Lid":
                    k = 0.93
                paint = base.diffuse_color[:3]
                if crystal and obj.name == "Icefall":
                    paint, k = ice, 1
                if ledges and part.name.startswith("Cap") and ring > 3:
                    paint = (.83,.178,.033)
                tint.data[v.index].color = (*(k * a for a in paint), 1)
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
    import oddities
    import grotto
    import pirate

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    grotto.build()
    pirate.build()
    ice.build()
    oddities.build()
    export()
