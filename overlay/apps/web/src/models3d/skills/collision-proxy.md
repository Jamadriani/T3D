# Collision Proxy Design

Adapted from `arjun988/blender-skills` (`collision-proxy`), MIT licensed.

## Designing Physics-Friendly Geometry
- Build solid exterior props (crates, rocks, vehicles, furniture) as clean closed convex-friendly shells so `Box` or `Hull` collision matches the visual silhouette tightly without invisible snag corners.
- For models with intentional walkable or pass-through openings (arches, doorways, windows, hollow rooms, tunnels), separate the frame into clean solid pillar/lintel/wall sub-blocks or clean thick walls so convex decomposition never seals the opening shut.

## Avoiding Hitbox Surprises
- Keep thin decorative protrusions (antennas, leaves, dangling cords, signs) as separate lightweight named parts so collision can be turned off on them in-engine without bloating the main collider's bounding box.
- Eliminate stray loose vertices or microscopic floating fragments outside the model bounds—they silently expand `Box` and `Hull` collision volumes far past the visible mesh.
