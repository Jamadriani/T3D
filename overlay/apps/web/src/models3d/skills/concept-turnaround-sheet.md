# Multi-View Concept & Turnaround Sheet

Adapted from `MengTo/Skills` (`character-turnaround-sheet`), MIT licensed.

## When to Use
Use this before writing `model.py` when the user describes a complex prop, creature, vehicle, or character without attaching reference pictures—and your agent has an image generation tool available. If no image generator is available, skip straight to modeling in Blender.

## Prompt Structure for Clean 3D References
Generate one multi-view turnaround sheet (16:9) saved inside the active version folder (for example `concept.png`) and inspect it before modeling:
- **Name every view and its direction left to right:** front view, three-quarter view, side profile facing right, and back view.
- **Shared scale and baseline:** keep all views at identical scale on one horizontal ground line with clear space between views.
- **Clear geometry silhouette:** for characters, specify an A-pose (arms ~30° away from the torso, empty hands, feet slightly apart, no hair blocking the face or loose floating straps). For props/vehicles, keep doors, handles, and trim clearly readable.
- **Flat, even, diffuse lighting:** plain light-neutral background, no cast shadows, no dramatic rim light, matte finish so painted highlights are not mistaken for surface colors.
- **No clutter:** forbid text labels, arrows, color swatches, inset close-ups, or extra figures.

## Quick Verification Before Modeling
Inspect the generated sheet before starting `model.py`:
- Confirm left/right asymmetries (straps, handles, logos, vents) stay on the same side across front, side, and back views.
- Confirm both profile and front silhouettes agree on proportions and height.
- Use the sheet as your reference authority alongside `preview.png` during Blender iterations.
