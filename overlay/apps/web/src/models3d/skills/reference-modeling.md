# Reference Matching & Proportion Gates

Adapted from `colinurbs/claude-modeling-skills` (`reference-modeling`, `game-asset-modeling`), MIT licensed.

## Avoid the Two Classic Failure Modes
1. **Stacked boxes:** placing rough primitives near each other without shaping their transitions, contours, or joints.
2. **Uniform slab extrusion:** matching a 2D side outline while leaving the 3D cross-section flat and uniform in thickness.

Real objects read as believable when their overall proportions, multi-view silhouettes, and 3D cross-section taper are all right.

## Measure First, Detail Second
- Record real-world overall dimensions (width, height, depth in metres) and key part ratios before writing geometry.
- Lock the primary silhouette first (usually side or front), then verify the perpendicular views (front, back, top/three-quarter) so depth, taper, and curvature match in 3D—not just from one camera angle.
- When the user attaches reference images, treat the image as the primary proportion authority: match silhouette contours, negative space, openings, and major landmarks before adding small surface details.

## Objective Preview Critique Loop
After each `build.py` run, inspect `preview.png` critically as concrete measurable deltas rather than vague impressions:
- List specific discrepancies by **part, direction, and approximate magnitude** (for example: *"roof is ~15% too tall relative to wheel diameter"*, *"handle sits ~2 cm too low and clips the rim"*, *"front taper is too boxy from the three-quarter view"*).
- Fix the **largest proportion or silhouette error first**, rebuild, and verify the improvement without regressing already-correct dimensions.
- Move on to secondary details and materials only after major proportions, contacts, and 3D form pass inspection.
