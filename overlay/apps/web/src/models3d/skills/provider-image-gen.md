# Provider-Aware Image Generation

Adapted from `adamd9/skill-image-gen` (`generate-image`), MIT licensed.

## Capability Detection & Safe Fallback
Because different agents expose different image tools, detect what is already available in your current environment without installing packages or asking the user for keys mid-build:
1. **Built-in agent image tool first:** if your agent provides a native image-generation tool or subagent (such as an image-generator subagent or built-in image tool), use it directly.
2. **Configured local provider keys (only if already set):** if no built-in image tool exists, check only whether an existing image-capable provider key is already configured in the environment before attempting a direct generation call.
3. **Graceful skip when unavailable:** never stall, fail the build, install third-party CLI tools, or ask the user to paste secrets into chat. If no image generator is available on the selected agent, skip image generation cleanly and build the 3D model directly in Blender.

## Output & Storage Discipline
- Save all generated reference sheets or texture images strictly inside the current version folder (never in unrelated workspace folders or home directories).
- Use clear, descriptive filenames (`concept_sheet.png`, `tex_albedo.png`) and keep aspect ratios aligned to purpose (`16:9` for turnaround sheets, `1:1` for seamless textures and decals).
- Keep generation count lean (typically 1 reference sheet and/or 1–2 key textures) so builds stay fast and cost-effective.
