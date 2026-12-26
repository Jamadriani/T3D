# Roblox MeshParts & UVs

Adapted from `WildCake/roblox-blender-modelling`, MIT licensed.

## Organize Parts by Motion, Not Construction History
- In Roblox Studio, each separate Blender object imports as its own `MeshPart`. Keep meaningful named parts the user may click or animate separately (wheels, doors, lid, turret, handle), and merge purely stationary trim, bolts, mounts, and sub-pieces that belong to the same rigid part.
- Do not split an object solely because it has multiple materials, disconnected bolt islands, or construction steps unless those pieces genuinely need independent selection or motion.
- For continuous surfaces (ramps, curved shells, joined segments), weld shared seams and remove internal end-cap faces so lighting and normals flow smoothly.

## Roblox Geometry & Scale Discipline
- Author at real-world metres (`1 stud = 0.28 m`), with clean non-negative scale and consistent outward normals.
- Keep every single object strictly at or below Roblox's **20,000-triangle** per-MeshPart limit (aim comfortably lower for props so collision and streaming stay lightweight).
- Design meaningful openings (doorways, archways, handles, hollow frames) with clean thickness so Roblox collision decomposition stays predictable.

## Single UV Set & Texel Quality
- Roblox `MeshPart` uses a **single UV map in `[0, 1]`**; preserve clean UVs with no zero-area triangles or unintended self-folding islands.
- Avoid elongated directional UV stretch (check aspect ratios on long beams, cylindrical sleeves, and curved panels) because higher texture resolution cannot fix stretched UVs.
- Keep unique markings, directional details, or text non-overlapping; stack mirrored or repeated islands only when symmetry and wear allow it.
- Leave clean island padding for mipmap filtering so colors do not bleed across UV borders at distance.
