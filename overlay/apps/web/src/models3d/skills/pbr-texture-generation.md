# Seamless PBR Textures & Decals

Adapted from `awesome-genmedia/skills` (`ai-texture-generator`), MIT licensed.

## When to Use
Use this when a model needs realistic surface artwork, signage, labels, fabric weaves, wood grain, masonry, or stylized painted textures that are hard to express with Blender procedural nodes alone—and your agent has an image generation tool available. If no image generator is available, fall back to clean procedural Principled BSDF materials.

## Prompt Structure for Tileable Albedo & Decals
Save generated textures inside the active version folder (for example `tex_wood.png`, `tex_label.png`) and load them cleanly into Blender's Principled BSDF:
- **Camera & lighting:** specify *photographed straight-on, orthographic flat surface, even diffuse lighting, zero cast shadows, no perspective distortion, no specular glare*.
- **Tiling:** for surface materials, specify *seamless tileable, continuous repeat on all four edges, square 1:1 format, game-ready albedo texture*.
- **Material specificity:** name exact surface structure, grain direction, scale, and age/wear (e.g., brushed steel scratches, oak knots, woven denim twill, weathered brick mortar joints).
- **Decals & graphics:** specify crisp flat artwork on a solid or clean background so UVs map cleanly without distortion.

## Wiring Generated Textures in Blender
- Assign base color / albedo images with `sRGB` color space to Principled BSDF `Base Color`.
- Derive subtle roughness variation or bump from the image (via a `ColorRamp` or `Bump` node with restrained strength) rather than leaving flat uniform shine across textured surfaces.
- Keep texture dimensions practical (`512x512` to `1024x1024` for props, up to `2048x2048` only for hero surfaces) and pack or save them inside the version folder so `build.py` bakes and exports them cleanly.
