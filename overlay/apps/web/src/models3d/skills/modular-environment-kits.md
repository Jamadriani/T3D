# Modular Environment Kits

Adapted from `EL4CTEO/blender-skills` (`blender-environment-kits`) and `arjun988/blender-skills` (`environment-artist`), MIT licensed.

## Grid & Pivot Discipline
- Choose one consistent snap grid (for Roblox: multiples of `0.28 m` = 1 stud, such as `4 studs = 1.12 m` or `8 studs = 2.24 m`; for general games: `0.5 m` or `1.0 m`) and keep every wall, floor, doorway, and trim piece aligned to that grid.
- Place every piece's pivot cleanly at a consistent corner or floor center (`min Z = 0`) with applied rotation and scale so adjacent modules snap seamlessly with zero light leaks or overlaps.
- Match wall thickness, baseboard height, trim profiles, and doorway openings across every piece in the kit so rotated 90° corners meet flush.

## Seam & Tile Continuity
- Keep end faces clean and closed where pieces terminate, and avoid extending decorative overhangs past the snap boundary unless designed as overlap trim.
- Keep procedural texture scale in world/object coordinates uniform across all kit pieces so brick, planks, or concrete tile cleanly across joined modules.
- Verify the piece's front, back, and side profiles in `preview.png` so both exterior and interior faces read cleanly.
