// Run from web with node scripts/import-local-tour.mjs /path/to/XMUM-Demo.html
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const source = readFileSync(process.argv[2], "utf8");
const photos = [];
let html = source.replace(/<script type="text\/plain" data-image>([^<]+)<\/script>/g, (_, data) => {
  photos.push(Buffer.from(data, "base64"));
  return "";
});
const inline = "'data:image/jpeg;base64,'+photos[i].textContent";
if (photos.length !== 39 || !html.includes(inline) || !html.includes(";go(7)")) {
  throw new Error("Check the scene mapping against this version of XMUM-Demo.html.");
}
html = html.replace(inline, "i+'.jpg'")
  .replace("const photos=Array.from(document.querySelectorAll('script[data-image]')),places=", "const places=")
  .replace(";go(7)", ";window.rotateTour=degrees=>{if(ready&&!busy&&!drag){yaw=wrap(yaw+degrees);render()}};const target=location.hash.slice(1);go(/^scene-([0-9]|[12][0-9]|3[0-8])$/.test(target) ? Number(target.slice(6)) : ({CANTEEN:0,LY3:4,B1:6,A3:8,TRACK:35})[target] ?? 7)")
  .replace(/[\u00b7\u2022\u2027\u2219\u22c5\u30fb\uff65\u2013\u2014\u2015]/g, "-");
mkdirSync("public/local-tour", { recursive: true });
photos.forEach((photo, i) => writeFileSync("public/local-tour/" + i + ".jpg", photo));
writeFileSync("public/local-tour/viewer.html", html);
