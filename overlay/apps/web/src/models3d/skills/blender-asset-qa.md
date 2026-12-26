# Mesh QA & Game Optimization

Adapted from `EL4CTEO/blender-skills` (`blender-asset-qa`, `blender-game-optimization`) and `arjun988/blender-skills` (`asset-optimization`), MIT licensed.

## Pre-Finish Geometry Cleanup
Before declaring a build done, ensure every generated mesh passes these checks:
- **No duplicate or loose geometry:** merge overlapping vertices by a small distance (`0.0001 m` or proportional to scale) and remove stray vertices, wire edges, and hidden interior faces.
- **Consistent outward normals:** recalculate face normals outward so no surface renders inside-out or dark in real-time viewports.
- **No negative or unapplied scale:** apply transforms cleanly so mirrored parts never flip face winding on export.
- **No z-fighting:** eliminate coplanar overlapping planes; give decals, labels, or trim panels a deliberate physical offset or bevel recess.
- **Clean contacts:** verify from all four angles in `preview.png` that attached pieces seat cleanly with no unintended gaps or floating sub-parts.

## Triangle Budget & Silhouette Allocation
- Spend triangles where they change the silhouette: curved outlines, bevels that catch highlights, and focal hero features.
- Keep flat faces, undersides, and small recessed details lean rather than subdividing everything uniformly.
- Prefer clean quads/triangles without degenerate zero-area faces or long skinny slivers that cause shading artifacts.
- Keep every individual named part comfortably under 20,000 triangles and the full asset lean for its intended use (under ~3,000 tris for low-poly, under ~15,000–20,000 tris for general props).
