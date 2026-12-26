# Anime character in code

Adapted from `andrewtdiz/anime-pilot` (MIT). Use this method whenever building a stylized anime, cel-shaded, Genshin-style, or toon 3D humanoid character in code (Three.js, Blender `bpy`, Unity, Godot, or Unreal).

## Core method

**Measure a drawing, write the measurements down as named tables of numbers, compute every part from them, render headless fixed views, compare against the reference, and adjust the specific number that is off.**

Every dimension gets a clear name and source (for example, half-width of the waist from front view). Change one thing per iteration and compare before/after views.

## Build order (do not skip steps)

1. **References.** Work from flat orthographic front, side, and back full-body views plus a head turnaround (front, three-quarter, side, back) on a plain mid-grey background—never guess from one perspective shot.
2. **Fast render loop.** Keep every build-and-preview pass under a minute with fixed studio camera angles.
3. **Skeleton / proportions.** Place joints at the exact measured heights first.
4. **Bare body as one solid.** Clothes are cut from or offset off the bare body so everything fits cleanly.
5. **Cel/toon look early.** Judge shapes in flat two-tone shading and outlines from the start, not realistic shading.
6. **Head and face.** Nail proportions, eyes, and profile before modeling clothes; the face decides whether the character reads well.
7. **Hair, then clothes, then hard gear** (belts, buckles, boots, accessories).
8. **Contact shade, painted seams, and prints.**
9. **Pose, walk/idle motion, and secondary springs** (hair and coat chains).

Always keep a complete figure in the preview—block every part roughly first, then refine one part at a time.

## What makes a 3D character look genuinely anime

- **Drawn, not realistically lit.** Flat base color with one crisp step into shadow; no muddy smooth gradients on skin.
- **Shadows have color.** Tint shadows rather than darkening to grey: rosy peach on skin, lavender on white cloth, deep blue on black cloth, cool slate on gear and hair.
- **The face is a drawing on a clean, nearly flat plane.** Keep the face bright and evenly lit so harsh directional shadows never carve cheek hollows.
- **Eyes carry the character.** Large, sharp, layered, darker under the upper lid, with crisp specular catchlights that shift subtly with view angle.
- **Consistent tinted outlines.** Dark lines tinted by the underlying surface color, faded out on inner cheeks and front nose.
- **Big calm silhouettes, minimal modeled clutter.** Paint seams, small folds, kneecaps, and decals instead of over-modeling tiny creases.
- **Zero hovering or poking through.** Hair rests gently on skull and chest; tight clothes hug the body; hide or sink covered skin by ~3 mm.

## Measured face proportions

Heights measured upward from chin as a share of chin-to-crown (excluding hair):

- **Eye center:** 37–39% up
- **Brows / nose tip / mouth:** 50% / 26% / 13.5% up
- **Face width at eyes:** ~60% of head height
- **Jaw width at mouth:** ~70% of width at eyes, tapering to a small pointed chin
- **Single eye:** ~27% of face width; height ~0.58× width (cool look) to ~0.65× width (gentle look)
- **Gap between eyes:** 1.1–1.3 eye widths
- **Nose protrusion:** ~7% of head height (subtle wedge for profile; from front only a tiny rosy shadow + short stroke)
- **Ears:** from brow height down to nose tip
- **Full body height:** ~6.5 heads tall (fewer for younger/chibi characters)

Common pitfalls to avoid: eyes too small, too high, or too close together; jaw too wide; chin too round.

### Head shape, normals & profile

- Define the skull by 7–10 horizontal cross-section cuts (half-width, front depth, back depth, squareness).
- Keep the face **nearly flat across the eyes**, turning sharply back at the temples so the far eye does not collapse to a sliver on a 3/4 turn.
- Blend face vertex normals toward a smooth egg/ellipsoid so lighting stays clean across nose and cheeks.
- Use warm peach skin (not near-white, or it merges into the sclera).
- For shader-driven faces viewed in profile (from ~18° to 90° off front): gently press the near cheek back, narrow the iris to ~60% width, reveal nose/lip/chin outline, and fade out the far eye before it clips past the nose bridge.

### Layered anime eyes (shader or high-res procedural texture)

Draw eyes in clean front-facing millimeter coordinates so curves stay crisp up close:

1. **Sclera (white):** slightly cool off-white, clearly brighter than skin.
2. **Iris:** flat stepped color bands (deep top under the lid, luminous lower crescent), dark outer rim, soft dark pupil.
3. **Upper-lid cast shadow:** crisp cool-grey band across both sclera and iris right under the lashes to set the eye into the head.
4. **Catchlights:** one large bright highlight high on the key-light side plus 2–3 tiny lower highlights opposite.
5. **Upper lashes:** bold dark arc thickest in the center with a sharp outer wing and 2–3 subtle tufts.
6. **Lower lid:** thin soft line strongest under the iris, fading toward the nose.
7. **Eyelid crease and brow** above (brows may subtly read through thin fringe).

For animated glisten: offset the iris slightly toward the viewer (refraction depth) while offsetting dome catchlights slightly opposite.

## Body, hands, hair & clothes

### Solid body & lofts

- Define trunk, neck, and limbs as smooth tables of cross-section cuts `(height, halfWidth, frontDepth, backDepth)` interpolated smoothly with Catmull-Rom or Hermite curves.
- When building with signed distance fields (SDF) + marching cubes / surface nets, blend limbs smoothly into torso with a smooth minimum:
  `melt(a, b, k) = min(a, b) - max(0, k - abs(a - b))^2 / (4 * k)` (with `k` in metres).
- Pull meshed vertices onto the zero-level surface along normalized gradients. Without an SDF mesher, loft clean ring tables and tuck seams beneath collars/sleeves/waistbands.
- Model arms in a relaxed **~60° downward A-pose** (not a horizontal T-pose, which collapses shoulders when lowered).

### Hands

- Build hands flat with fingers fanned cleanly (palm + five 3-joint tapering fingers, middle longest, thumb set lower and rotated inward toward palm), then bend into a relaxed rest pose.

### Hair

1. Build a **base volume shell** traced from front, side, and back at least **6 mm off the skull**; check the crown from above.
2. Layer **ribbon/clump strands** (fringe, side locks, back) with lens-shaped cross-sections widest near the middle and tapering to crisp tips.
3. Vary strand width, length, and gaps—uniform strands look like a comb. Block large clumps first, then add a few thin loose accent strands.
4. Seat front locks cleanly over the chest (~5–15 mm off the body surface so they neither hover nor clip).

### Clothes & gear

- **Tight garments** (tops, trousers, gloves): offset the bare body outward by **~2 mm**, trim at hems, and roll hem edges inward slightly for visible fabric thickness.
- **Loose garments** (coats, skirts, wide sleeves): loft cross-section sheets with **~3 mm thickness** and a distinct inner lining; sculpt only a few broad waves widening toward the hem.
- **Hard accessories** (belts, buckles, boots, armor): crisp beveled solids laid directly onto the body/garment surface rather than eyeballed in space.
- **Prevent clipping:** sink or remove completely covered skin by ~3 mm beneath clothing.
- Parameterize dependent heights (trims, zippers, hems, linings share one variable).

## Cel shading, outlines & contact shade

- **Two-tone step:** compute `turned = dot(n, key) * 0.5 + 0.5 + (open - 0.5) * 0.5`, then step sharply around `0.5` (`smoothstep(0.495, 0.525, turned)` for cloth/gear, wider `0.47..0.57` for skin/hair).
- **Tinted shade multipliers:**
  - Skin: `(0.93, 0.76, 0.73)`
  - Light cloth: `(0.64, 0.62, 0.78)`; dark cloth: `(0.50, 0.50, 0.62)`
  - Gear/leather/metal: `(0.52, 0.52, 0.64)`
  - Hair: `(0.60, 0.60, 0.74)`
- Keep white cloth luminance slightly below 0.88 so highlights and bloom still read cleanly.
- **Rim & specular:** add a subtle Fresnel rim (`smoothstep(0.60, 0.80, 1 - max(0, dot(n, v)))`) on clothes/hair (never on the face) so dark outfits separate from dark scenes; add one crisp specular band (`smoothstep(0.90, 0.95, dot(n, h))`) on leather/metal/rubber.
- **Inverted-hull outline:** render back faces expanded along smooth averaged normals (`clamp(dist * pixelSize * 1.6, 0.0004, 0.006)` metres) in dark tinted ink (warm brown-dark on skin, deep navy-tinted dark on clothes/hair). Mask outline off the inner face/nose.
- **Hair highlight bands:** paint stylized pale jagged halo bands around the crown rather than relying on realistic glossy specular.
- **Contact shade:** bake subtle short-range occlusion (~6 cm) under collars, belts, and hems—never bake dirty AO onto the face (paint jaw/fringe shadows cleanly instead).
- For **Three.js / glTF (`model.glb`)** outputs where custom shaders aren't active in the viewer: use flat-toned `MeshStandardMaterial` with high roughness (`0.78–0.92`) on skin/cloth, crisp low-roughness (`0.25–0.4`) on leather/metal accents, clean vertex colors or procedural `DataTexture` eye/seam/shadow paint, and optional inverted-hull outline meshes with smooth normals.

## Rigging, motion & QA checklist

- Use standard humanoid bone names and analytical distance/height weight blends (≤4 bones per vertex); give skin and tight clothes identical weights.
- For damped secondary hair/coat chains, use higher stiffness at root than tip (e.g., hair root/tip `17/9`, damping `0.60`, max bend `15°`; front locks `25/15`, damping `0.68`, max bend `11°`) with capsule body colliders.
- **Final visual inspection before marking done:**
  - **Head orbit:** no squashed features, missing profile nose, or jagged chin steps.
  - **Side & back:** zero cloth poke-through, hovering hair, or hollow joints.
  - **Close-up:** clean tapered fingers, crisp eye layers, solid hems.
  - **Feet on ground (`Y = 0` / `Z = 0`):** soles sit flush without floating or sinking.
