// The same-origin panoramas live in their own documents. Reuse the active
// Compass palette and any loaded fonts without importing the app's CSS reset.
export function themeTour(doc: Document | null) {
  if (!doc || doc.getElementById("compass-tour-theme")) return;
  const style = getComputedStyle(document.documentElement);
  const root = doc.documentElement;
  root.style.colorScheme = style.colorScheme;
  for (const name of ["font-sans", "surface", "surface-2", "label", "accent", "accent-soft", "marker", "frame", "shadow-sm"]) {
    root.style.setProperty("--" + name, style.getPropertyValue("--" + name));
  }
  document.fonts.forEach(face => {
    if (face.family.includes("DM Sans") && face.status === "loaded") doc.fonts.add(face);
  });
  root.dataset.viewer = doc.getElementById("places") ? "campus" : "room";
  const link = doc.createElement("link");
  link.id = "compass-tour-theme";
  link.rel = "stylesheet";
  link.href = "/compass-tour.css";
  doc.head.append(link);
}
