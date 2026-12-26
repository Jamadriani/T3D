// Zero-dependency helpers for the hidden system-wide 3D Studio assist tag.
export const ASSIST_OPEN = "<t3_3d_studio_assist>";
export const ASSIST_CLOSE = "</t3_3d_studio_assist>";
const ASSIST_BLOCK_RE = /\n*<t3_3d_studio_assist>[\s\S]*?<\/t3_3d_studio_assist>\s*$/;

/** Removes the hidden system-wide 3D Studio addendum when displaying user messages in chat. */
export function strip3dStudioAssist(text: string): {
  readonly text: string;
  readonly assisted: boolean;
} {
  if (!text.includes(ASSIST_OPEN)) return { text, assisted: false };
  const cleaned = text.replace(ASSIST_BLOCK_RE, "").trimEnd();
  return { text: cleaned, assisted: true };
}
