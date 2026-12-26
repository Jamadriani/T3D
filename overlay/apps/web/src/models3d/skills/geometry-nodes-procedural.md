# Geometry Nodes & Procedural Arrays

Adapted from `EL4CTEO/blender-skills` (`blender-geometry-nodes`) and `arjun988/blender-skills` (`procedural-modeling`), MIT licensed.

## When Procedural Generation Shines
- Use Blender modifiers (`ARRAY`, `CURVE`, `SCREW`) or Geometry Nodes for repeating structural patterns: picket fences, spiral staircases, chain links, bridge cables, roof tiles, gear teeth, spokes, and stone walls.
- Drive spacing, counts, and variations from clean top-level Python constants so later edits (longer fence, more spokes, steeper roof) are one-line changes.

## Clean Realization for Export
- Always realize instanced Geometry Nodes outputs (`GeometryNodeRealizeInstances`) or convert to evaluated mesh geometry cleanly before `build.py` exports so GLB/FBX files never arrive empty.
- Preserve UV coordinates and material assignments explicitly (`SetMaterial`, face-corner UV attributes) inside node trees, and verify triangle counts stay well inside game/Roblox budgets before realizing dense arrays.
- Bound repeat and scatter counts conservatively so memory and build times remain fast.
