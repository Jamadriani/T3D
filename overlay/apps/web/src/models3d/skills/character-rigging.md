# Character Rigging & Game Skeletons

Adapted from `EL4CTEO/blender-skills` (`blender-character-rigging`), MIT licensed.

## Clean Rest Pose & Joint Placement
- Place pivots inside the real anatomical joint centers (ankles, knees with slight forward bend, hips, spine, shoulders, elbows with slight backward bend, wrists, neck) in a symmetric A-pose or T-pose facing `-Y`, up `+Z`.
- Keep one clean root bone at `(0, 0, 0)` with zero unapplied object transforms (`scale = 1`, `rotation = 0`) on both the armature and bound meshes.

## Game-Ready Skinning Limits
- Limit skin weights to at most **4 bone influences per vertex**, normalize all deform weights so they sum to `1.0`, and leave zero vertex weights on the `Root` bone.
- Ensure every bending joint (shoulders, elbows, hips, knees) has supporting edge loops so limbs bend without collapsing or pinching.
- For Roblox R15 characters, align bone naming (`Root`, `HumanoidRootNode`, `LowerTorso`, `UpperTorso`, `Head`, `Left/RightUpperArm`, `LowerArm`, `Hand`, `UpperLeg`, `LowerLeg`, `Foot`) cleanly to the target skeleton.
