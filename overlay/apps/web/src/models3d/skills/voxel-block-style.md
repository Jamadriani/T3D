# Voxel / Block-Craft Style

Adapted from `arjun988/blender-skills` (`voxel-style`), MIT licensed.

## Strict Grid-Aligned Voxel Construction
- Choose one uniform voxel cube unit (for example `0.07 m` = 0.25 stud or `0.14 m` = 0.5 stud) and snap every block coordinate and dimension strictly to integer multiples of that voxel grid.
- Avoid rotated diagonal cylinders, smooth spheres, or angled bevels that break the voxel aesthetic—approximate curves cleanly through stepped voxel silhouettes.

## Clean Geometry & Palette
- Merge adjacent same-material blocks cleanly and remove hidden internal faces between touching voxels so triangle counts stay lean and z-fighting never appears.
- Use crisp flat shading with a tight, intentional color palette (4–8 distinct colors) and subtle matte-to-satin roughness (`Roughness ~ 0.6–0.85`).
