# Roblox Studio Physics & Import

Adapted from `EL4CTEO/roblox-skills` (`roblox-physics`, `roblox-world-building`), MIT licensed.

## Collision Fidelity Selection
Choose the lightest `MeshPart.CollisionFidelity` that preserves gameplay behavior:
- `Box` — simple rectangular props, crates, walls, and distant background pieces.
- `Hull` — closed convex or mostly convex props (barrels, vehicles, furniture, statues) where players should not enter the interior.
- `Default` — balanced convex decomposition for moderately concave shapes.
- `PreciseConvexDecomposition` — only when a model has a genuine gameplay opening players or projectiles must pass through (arches, open frames, hollow rooms, tunnels).

## Assemblies, Anchoring & Runtime Efficiency
- Anchor static props and architectural models (`Anchored = true`) so they do not fall, jitter, or waste physics CPU.
- For multi-part models intended to move together as one rigid assembly, connect parts with `WeldConstraint` (preserving their imported relative offsets) and set a sensible `PrimaryPart`.
- Disable `CanTouch = false` on decorative sub-parts that do not need `Touched` events, and `CanCollide = false` / `CanQuery = false` on pure visual trim where appropriate.

## Studio Placement Verification
- Verify imported dimensions in studs (`1 m ≈ 3.5714 studs`, `1 stud = 0.28 m`), upright Y-up orientation, and front direction.
- Ground the model cleanly on the floor/surface without sinking or floating, and confirm colors/SurfaceAppearance maps rendered cleanly without inverted normals.
- Never alter unrelated parts, scripts, or lighting in the open place, and never save or publish the place unless explicitly asked.
