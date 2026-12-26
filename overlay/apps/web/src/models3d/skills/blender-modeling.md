# Hard-Surface & Modifier Modeling

Adapted from `EL4CTEO/blender-skills` (`blender-hardsurface-modeling`) and `arjun988/blender-skills` (`blender-modeler`), MIT licensed.

## Core Construction Order
1. Establish the dominant silhouette and real-world dimensions from front, side, and three-quarter angles before cutting panels or adding small fasteners.
2. Build connected shells using profiles, edge loops, extrusions, insets, and curves rather than stacking disconnected primitives.
3. Keep parts joined or intentionally recessed: seat controls on collars with a visible gap, give openings a rim and recessed interior, and let beveled edges catch light at material transitions.

## Preferred Modifier Stack Order
Apply or evaluate modifiers in this order:
1. `MIRROR` — exact symmetry across X before asymmetrical details.
2. `ARRAY` — linear or radial repetition (spokes, vents, bolts, ribs).
3. `SOLIDIFY` — consistent wall thickness on open shells.
4. `BOOLEAN` — decisive cuts (use `EXACT` or `MANIFOLD` solver on closed meshes; avoid coplanar tangent faces that create slivers).
5. `BEVEL` — physical-scale edge radius (use `ANGLE` or `WEIGHT` with `bevel_weight_edge`; keep bevel widths consistent across parts made by the same process).
6. `WEIGHTED_NORMAL` — crisp flat panels without shading gradients on mid-poly meshes.
7. `SUBSURF` — only when edge loops or `crease_edge` weights support the curvature without pinching.

## Precision & Smoothness Rules
- Always apply non-uniform scale (`transform_apply(scale=True)`) before bevels, solidifies, or booleans so widths and offsets stay true in metres.
- Choose cylinder and curve segment counts from visible silhouette radius rather than guessing; put more segments on curved outlines and keep flat surfaces lean.
- Mark sharp boundaries (`sharp_edge`) explicitly on hard-surface breaks and place poles away from highlight paths.
- Check contact points and clearances from every angle in `preview.png` so nothing floats or interpenetrates unexpectedly.
