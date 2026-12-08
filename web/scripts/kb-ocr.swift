// OCR for image-only PDF handbooks with macOS Vision (no extra install; macOS only).
// Usage: swift scripts/kb-ocr.swift file.pdf > pages.json
// Prints one array per page of {str, x, y, h, w} in PDF points, origin bottom left, like pdf.js text items.
import Foundation
import PDFKit
import Vision

guard CommandLine.arguments.count == 2, let doc = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else {
  FileHandle.standardError.write("usage: swift kb-ocr.swift file.pdf\n".data(using: .utf8)!)
  exit(2)
}

let scale: CGFloat = 3 // about 216 dpi, enough for small body text
var pages: [[[String: Any]]] = []
for i in 0..<doc.pageCount {
  guard let page = doc.page(at: i) else { pages.append([]); continue }
  let box = page.bounds(for: .mediaBox)
  let size = CGSize(width: box.width * scale, height: box.height * scale)
  let ctx = CGContext(data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.setFillColor(.white)
  ctx.fill(CGRect(origin: .zero, size: size))
  ctx.scaleBy(x: scale, y: scale)
  page.draw(with: .mediaBox, to: ctx)
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = true
  request.recognitionLanguages = ["en-US"]
  try VNImageRequestHandler(cgImage: ctx.makeImage()!).perform([request])
  let lines = (request.results ?? []).compactMap { obs -> [String: Any]? in
    guard let top = obs.topCandidates(1).first, top.confidence >= 0.3 else { return nil }
    let r = obs.boundingBox // normalised, origin bottom left
    return ["str": top.string, "x": r.minX * box.width, "y": r.minY * box.height, "h": r.height * box.height, "w": r.width * box.width]
  }
  pages.append(lines)
  FileHandle.standardError.write("page \(i + 1)/\(doc.pageCount): \(lines.count) lines\n".data(using: .utf8)!)
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: pages))
