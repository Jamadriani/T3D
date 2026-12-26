# 3D Printing Watertight Prep

Adapted from `EL4CTEO/blender-skills` (`blender-asset-qa` print profile), MIT licensed.

## Watertight Manifold Rules
- Every printed part must be a **closed, watertight manifold shell**: zero open holes, zero non-manifold edges (every edge shared by exactly 2 faces), zero stray loose vertices or floating wire edges, and consistent outward normals.
- Never use zero-thickness planes or paper-thin fins; enforce real minimum wall thickness (at least `1.5–2.0 mm` at intended print size) so slicers do not drop thin walls.

## Printability & Base Stability
- Provide a clean, flat bottom contact plane resting solidly on `Z = 0` so the model adheres to the print bed without unnecessary rafts.
- Avoid extreme unsupported horizontal overhangs (> 45°–50°) or fragile thin spires where a subtle chamfer, gusset, or thicker support join makes the print far stronger.
- Join intersecting sub-parts cleanly (or overlap solidly with watertight shells) so exporting to **STL** slices cleanly without internal void glitches.
