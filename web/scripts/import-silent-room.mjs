// Input is the standalone N206 panorama, including the original embedded XMUM WebP.
import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync(process.argv[2], "utf8");
if (!html.includes("N206") || !html.includes("photo.src='data:image/webp;base64,") || !html.includes("function render()")) {
  throw Error("Expected the verified N206-360.html viewer.");
}
const bridge = `
if (location.search === "?live") {
  spin.hidden = true;
  window.rotateTour = degrees => {
    if (draw && !drag) { yaw += degrees; render(); }
  };
}
`;
writeFileSync("public/local-tour/silent-room.html", html.replace("</script>", bridge + "</script>"));
