const LIMIT = 10000;

async function pdfText(file: File) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdf.getDocument({ data: await file.arrayBuffer(), useWorkerFetch: false, disableFontFace: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > 50) throw Error();
    let text = "";
    for (let i = 1; i <= doc.numPages && text.length <= LIMIT; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("") + "\n";
      page.cleanup();
    }
    return text;
  } finally {
    await task.destroy();
  }
}

async function wordText(file: File) {
  const { unzipSync } = await import("fflate");
  const path = "word/document.xml";
  let found = false;
  const xml = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: entry => {
      if (entry.name !== path || found || !entry.originalSize || entry.originalSize > 4000000) return false;
      found = true;
      return true;
    },
  })[path];
  if (!xml) throw Error();
  const source = new TextDecoder("utf-8", {fatal: true}).decode(xml);
  if (/<!DOCTYPE/i.test(source)) throw Error();
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.querySelector("parsererror")) throw Error();
  return Array.from(doc.getElementsByTagNameNS("*", "p"), p =>
    Array.from(p.getElementsByTagNameNS("*", "t"), t => t.textContent).join("")
  ).join("\n");
}

export async function readDocument(file: File) {
  if (!/\.(pdf|docx|txt|md|csv)$/i.test(file.name)) throw Error("Choose a PDF, DOCX, TXT, MD or CSV file.");
  if (file.size > 5000000) throw Error("Choose a file under 5 MB.");
  let text: string;
  try {
    text = (/\.pdf$/i.test(file.name) ? await pdfText(file)
      : /\.docx$/i.test(file.name) ? await wordText(file)
      : new TextDecoder("utf-8", {fatal: true}).decode(await file.arrayBuffer())).trim();
    if (!text || text.includes("\0")) throw Error();
  } catch {
    throw Error("No readable text. Choose an unlocked text PDF (up to 50 pages), DOCX or UTF-8 text file.");
  }
  return { text: text.slice(0, LIMIT), truncated: text.length > LIMIT };
}
