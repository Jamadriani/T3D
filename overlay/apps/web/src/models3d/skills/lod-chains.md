# LOD Chains (LOD0 / LOD1 / LOD2)

Adapted from `arjun988/blender-skills` (`lod-pipeline`), MIT licensed.

## Silhouette-First Reduction Strategy
- Design hero models so their primary silhouette comes from clean medium-resolution base forms while secondary micro-details (bolts, bevels, small vents, interior trim) can simplify cleanly without breaking the outline.
- Keep UV borders, sharp material seams, and major outline contours intact when targeting aggressive triangle budgets so distant views never suffer shading pops or color bleeding.

## Practical Engine Budgets
- Aim for crisp silhouette preservation across detail tiers: hero close-up (`LOD0`, ~4,000–15,000 tris), mid-distance (`LOD1`, ~40–50% of LOD0), and distant/background prop (`LOD2`, ~15–25% of LOD0).
- For Roblox MeshParts, remember `RenderFidelity = Automatic` generates runtime LODs automatically—ship one clean, well-proportioned base mesh rather than stacking duplicate LOD objects inside the same file.
