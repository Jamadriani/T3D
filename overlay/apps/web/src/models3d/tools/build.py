"""Builds one version of a model for the 3D Models panel in T3 Code.

blender -b --factory-startup --python build.py -- <version folder>

Runs `model.py` from that folder in an empty scene, then writes next to it:
  preview.png  four renders, to check the result by eye
  model.fbx    for Unity, Unreal and Roblox
  model.glb    what the panel shows, one node per named part
  build.json   what was built, written last

Every mesh stays its own object, so the panel can tell the parts apart. Procedural materials are
baked to images first, because GLB and FBX can only carry images and plain values.
"""

import json
import math
import os
import re
import runpy
import sys
import traceback
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
FOLDER = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
TEXTURE_SIZE = 1024
TILE = 400
# Roblox refuses a single mesh above this, and every named part becomes one mesh there.
PART_LIMIT = 20_000
# Principled inputs that a texture can drive in both GLB and FBX.
BAKED_INPUTS = {"Base Color": "sRGB", "Roughness": "Non-Color", "Metallic": "Non-Color"}


def principled(material):
    if not material or not material.node_tree:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def output_of(material):
    nodes = [n for n in material.node_tree.nodes if n.type == "OUTPUT_MATERIAL"]
    return next((n for n in nodes if n.is_active_output), nodes[0] if nodes else None)


def is_procedural(socket):
    return socket.is_linked and socket.links[0].from_node.type != "TEX_IMAGE"


def procedural_inputs(material):
    shader = principled(material)
    if not shader:
        return []
    names = [name for name in BAKED_INPUTS if is_procedural(shader.inputs[name])]
    normal = shader.inputs["Normal"]
    if normal.is_linked and not (
        normal.links[0].from_node.type == "NORMAL_MAP"
        and normal.links[0].from_node.inputs["Color"].is_linked
        and normal.links[0].from_node.inputs["Color"].links[0].from_node.type == "TEX_IMAGE"
    ):
        names.append("Normal")
    return names


def select_only(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for item in objects:
        item.hide_set(False)
        item.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def collect_parts():
    """Turns curves, text and modifiers into plain meshes and drops everything else."""
    for item in list(bpy.context.scene.objects):
        if item.hide_render or item.type not in {"MESH", "CURVE", "FONT", "SURFACE", "META"}:
            if item.type != "EMPTY":
                bpy.data.objects.remove(item, do_unlink=True)
    shapes = [o for o in bpy.context.scene.objects if o.type != "EMPTY"]
    if not shapes:
        raise SystemExit("model.py made no visible objects.")
    select_only(shapes)
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.convert(target="MESH")
    shapes = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons)]
    if not shapes:
        raise SystemExit("model.py made objects without any faces.")
    select_only(shapes)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for item in list(bpy.context.scene.objects):
        if item not in shapes:
            bpy.data.objects.remove(item, do_unlink=True)
    return shapes


def bounds(parts):
    points = [part.matrix_world @ Vector(corner) for part in parts for corner in part.bound_box]
    low = Vector(min(p[i] for p in points) for i in range(3))
    high = Vector(max(p[i] for p in points) for i in range(3))
    return low, high


def stand_on_ground(parts):
    low, high = bounds(parts)
    shift = Vector((-(low.x + high.x) / 2, -(low.y + high.y) / 2, -low.z))
    for part in parts:
        part.location += shift
    bpy.context.view_layer.update()


def bake_part(part):
    """Bakes this part's procedural materials into images of its own."""
    baked = 0
    for slot in part.material_slots:
        names = procedural_inputs(slot.material)
        if not names:
            continue
        material = slot.material = slot.material.copy()
        tree, shader, output = material.node_tree, principled(material), output_of(material)
        if "Baked" not in part.data.uv_layers:
            select_only([part])
            layer = part.data.uv_layers.new(name="Baked")
            part.data.uv_layers.active = layer
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01)
            bpy.ops.object.mode_set(mode="OBJECT")
        uv = tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "Baked"
        done = []
        for name in names:
            label = re.sub(r"[^a-z0-9]+", "_", f"{part.name}_{material.name}_{name}".lower())
            image = bpy.data.images.new(label, TEXTURE_SIZE, TEXTURE_SIZE)
            image.colorspace_settings.name = BAKED_INPUTS.get(name, "Non-Color")
            target = tree.nodes.new("ShaderNodeTexImage")
            target.image = image
            tree.links.new(uv.outputs["UV"], target.inputs["Vector"])
            tree.nodes.active = target
            # Other slots of this part need a bake target too; without one Blender stops.
            spare = []
            for other in part.material_slots:
                if other.material and other.material.node_tree and other.material != material:
                    node = other.material.node_tree.nodes.new("ShaderNodeTexImage")
                    node.image = bpy.data.images.new("spare", 8, 8)
                    other.material.node_tree.nodes.active = node
                    spare.append((other.material.node_tree, node))
            select_only([part])
            if name == "Normal":
                bpy.ops.object.bake(type="NORMAL", margin=8)
            else:
                # Baked as light: a diffuse bake comes out black wherever the material is metal.
                glow = tree.nodes.new("ShaderNodeEmission")
                surface = output.inputs["Surface"].links[0].from_socket
                tree.links.new(shader.inputs[name].links[0].from_socket, glow.inputs["Color"])
                tree.links.new(glow.outputs["Emission"], output.inputs["Surface"])
                bpy.ops.object.bake(type="EMIT", margin=8)
                tree.links.new(surface, output.inputs["Surface"])
                tree.nodes.remove(glow)
            for other_tree, node in spare:
                bpy.data.images.remove(node.image)
                other_tree.nodes.remove(node)
            (FOLDER / "textures").mkdir(exist_ok=True)
            image.filepath_raw = str(FOLDER / "textures" / f"{label}.png")
            image.file_format = "PNG"
            image.save()
            done.append((name, target))
        for name, target in done:
            if name == "Normal":
                node = tree.nodes.new("ShaderNodeNormalMap")
                node.uv_map = "Baked"
                tree.links.new(target.outputs["Color"], node.inputs["Color"])
                tree.links.new(node.outputs["Normal"], shader.inputs["Normal"])
            else:
                tree.links.new(target.outputs["Color"], shader.inputs[name])
        baked += len(done)
    if baked:
        keep_one_uv_set(part)
    return baked


def keep_one_uv_set(part):
    """Roblox reads a single UV set, so the ones no image uses any more go."""
    for slot in part.material_slots:
        if not slot.material or not slot.material.node_tree:
            continue
        for node in slot.material.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image:
                source = node.inputs["Vector"]
                if (not source.is_linked or source.links[0].from_node.type != "UVMAP"
                        or source.links[0].from_node.uv_map != "Baked"):
                    return
    for name in [layer.name for layer in part.data.uv_layers if layer.name != "Baked"]:
        part.data.uv_layers.remove(part.data.uv_layers[name])


def use_cycles(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False


def render_preview(parts):
    """Four views on one sheet: front three-quarter, front, side and back three-quarter."""
    scene = bpy.context.scene
    low, high = bounds(parts)
    center, radius = (low + high) / 2, max((high - low).length / 2, 1e-4)
    use_cycles(16)
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = TILE
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("preview")
    scene.world = world
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    # Lighter above than below, so metal has something to reflect.
    ramp = world.node_tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.12, 0.125, 0.13, 1)
    ramp.color_ramp.elements[1].color = (0.85, 0.87, 0.9, 1)
    axis = world.node_tree.nodes.new("ShaderNodeSeparateXYZ")
    place = world.node_tree.nodes.new("ShaderNodeTexCoord")
    height = world.node_tree.nodes.new("ShaderNodeMapRange")
    height.inputs["From Min"].default_value = -1
    links = world.node_tree.links
    links.new(place.outputs["Generated"], axis.inputs["Vector"])
    links.new(axis.outputs["Z"], height.inputs["Value"])
    links.new(height.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], background.inputs["Color"])
    sun = bpy.data.objects.new("preview_sun", bpy.data.lights.new("preview_sun", "SUN"))
    sun.data.energy = 3.0
    sun.data.angle = 0.3
    sun.rotation_euler = (math.radians(50), math.radians(8), math.radians(35))
    camera = bpy.data.objects.new("preview_camera", bpy.data.cameras.new("preview_camera"))
    camera.data.angle = math.radians(30)
    camera.data.clip_start, camera.data.clip_end = radius / 100, radius * 100
    for helper in (sun, camera):
        scene.collection.objects.link(helper)
    scene.camera = camera
    distance = radius / math.sin(math.radians(15)) * 1.05
    sheet = np.ones((TILE * 2, TILE * 2, 4), dtype=np.float32)
    draft = FOLDER / ".view.png"
    views = [(-0.7, -1.0, 0.5), (0, -1, 0.08), (1, 0, 0.08), (0.7, 1.0, 0.5)]
    for index, view in enumerate(views):
        direction = Vector(view).normalized()
        camera.location = center + direction * distance
        camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(draft)
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(str(draft), check_existing=False)
        pixels = np.empty(TILE * TILE * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        bpy.data.images.remove(image)
        row, column = 1 - index // 2, index % 2
        sheet[row * TILE : (row + 1) * TILE, column * TILE : (column + 1) * TILE] = pixels.reshape(
            TILE, TILE, 4
        )
    draft.unlink(missing_ok=True)
    result = bpy.data.images.new("preview", TILE * 2, TILE * 2)
    result.pixels.foreach_set(sheet.ravel())
    result.filepath_raw = str(FOLDER / "preview.png")
    result.file_format = "PNG"
    result.save()
    for helper in (sun, camera):
        bpy.data.objects.remove(helper, do_unlink=True)


def export(parts):
    select_only(parts)
    # Written under another name first, so the panel never reads half a file.
    draft = FOLDER / ".model.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(draft), export_format="GLB", use_selection=True, export_animations=False
    )
    fbx = FOLDER / ".model.fbx"
    try:
        bpy.ops.export_scene.fbx(
            filepath=str(fbx),
            use_selection=True,
            object_types={"MESH"},
            apply_unit_scale=True,
            bake_space_transform=True,
            path_mode="COPY",
            embed_textures=True,
            bake_anim=False,
        )
        os.replace(fbx, FOLDER / "model.fbx")
    except Exception as error:  # The model itself is fine without it.
        # An earlier build's FBX would now be offered for the wrong model.
        (FOLDER / "model.fbx").unlink(missing_ok=True)
        print(f"WARNING FBX was not written: {error}")
    os.replace(draft, FOLDER / "model.glb")


def warnings_for(counts, parts, triangles):
    notes = []
    heavy = [f"{name} ({count})" for name, count in counts if count > PART_LIMIT]
    if heavy:
        notes.append(f"Over {PART_LIMIT} triangles in one part: {', '.join(heavy)}")
    generic = [
        p.name
        for p in parts
        if re.match(r"(Cube|Sphere|Cylinder|Cone|Plane|Torus|Circle|Icosphere|Mesh|Object)\b", p.name)
    ]
    if generic:
        notes.append(f"Give these parts real names: {', '.join(generic[:12])}")
    bare = [p.name for p in parts if not any(s.material for s in p.material_slots)]
    if bare:
        notes.append(f"No material on: {', '.join(bare[:12])}")
    unsupported = {
        s.material.name
        for p in parts
        for s in p.material_slots
        if s.material and not principled(s.material)
    }
    if unsupported:
        notes.append(f"Not a Principled BSDF, will export grey: {', '.join(sorted(unsupported))}")
    if triangles > 100_000:
        notes.append(f"{triangles} triangles is heavy. Lower the segment counts")
    return notes


def main():
    previous = FOLDER / "build.json"
    number = 1
    if previous.exists():
        try:
            number = int(json.loads(previous.read_text("utf-8"))["build"]) + 1
        except (ValueError, KeyError, TypeError):
            pass
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    sys.path.insert(0, str(FOLDER))
    runpy.run_path(str(FOLDER / "model.py"), run_name="__main__")
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    parts = collect_parts()
    stand_on_ground(parts)
    use_cycles(1)
    baked = sum(bake_part(part) for part in parts)
    counts = []
    for part in parts:
        part.data.calc_loop_triangles()
        counts.append((part.name, len(part.data.loop_triangles)))
    triangles = sum(count for _, count in counts)
    low, high = bounds(parts)
    notes = warnings_for(counts, parts, triangles)
    render_preview(parts)
    export(parts)
    names = sorted({re.sub(r"\.\d{3,}$", "", part.name) for part in parts})
    summary = {
        "build": number,
        "triangles": triangles,
        "size_m": [round(v, 4) for v in (high - low)],
        "parts": names,
        "baked_textures": baked,
        "warnings": notes,
    }
    draft = FOLDER / ".build.json"
    draft.write_text(json.dumps(summary, indent=2), "utf-8")
    os.replace(draft, previous)
    print(f"BUILD OK {json.dumps(summary)}")


if __name__ == "__main__":
    try:
        main()
    except SystemExit as stop:
        print(f"BUILD FAILED {stop}")
        sys.stdout.flush()
        os._exit(1)
    except BaseException:
        traceback.print_exc()
        print("BUILD FAILED see the traceback above")
        sys.stdout.flush()
        os._exit(1)
