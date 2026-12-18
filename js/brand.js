const OK = /^data:image\/png;base64,[A-Za-z0-9+/=]{20,90000}$/;
export const iconOf = b => b && OK.test(b.icon || "") ? b.icon : "";
export function useIcon(b) {
  const src = iconOf(b); document.querySelectorAll("link[rel=icon]").forEach(l => { if (src) l.remove(); else l.disabled = false; });
  if (src) { const l = document.createElement("link"); l.rel = "icon"; l.type = "image/png"; l.href = src; document.head.append(l); }
  else if (!document.querySelector("link[rel=icon]")) { const l = document.createElement("link"); l.rel = "icon"; l.type = "image/svg+xml"; l.href = "/favicon.svg"; document.head.append(l); }
}
export async function toIcon(file) {
  if (!/^image\//.test(file.type) && !/\.ico$/i.test(file.name)) throw new Error("Pick a picture: PNG, JPG, SVG or ICO.");
  if (file.size > 5e6) throw new Error("That picture is too big. Use one under 5 MB.");
  const url = URL.createObjectURL(file), img = new Image();
  try { await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("That picture couldn't be opened. Try a PNG.")); img.src = url; }); }
  finally { URL.revokeObjectURL(url); }
  const c = document.createElement("canvas"), w = img.naturalWidth || 64, h = img.naturalHeight || 64, s = Math.min(64 / w, 64 / h); c.width = c.height = 64;
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, (64 - w * s) / 2, (64 - h * s) / 2, w * s, h * s);
  return c.toDataURL("image/png");
}
