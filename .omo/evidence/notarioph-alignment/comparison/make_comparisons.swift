import AppKit

struct ComparisonSpec {
  let name: String
  let sourceRectFromTop: NSRect
  let implementationPath: String
}

let workspace = "/Users/sean/PROJECTS/qlegal-new"
let boardPath = "\(workspace)/docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png"
let outputDirectory = "\(workspace)/.omo/evidence/notarioph-alignment/comparison"

guard let board = NSImage(contentsOfFile: boardPath) else {
  fatalError("Could not open reference board")
}

let specs = [
  ComparisonSpec(
    name: "welcome",
    sourceRectFromTop: NSRect(x: 165, y: 300, width: 155, height: 440),
    implementationPath: "\(workspace)/apps/mobile/build/evidence/onb-1/welcome@100.png"
  ),
  ComparisonSpec(
    name: "how-it-works",
    sourceRectFromTop: NSRect(x: 325, y: 300, width: 165, height: 440),
    implementationPath: "\(workspace)/apps/mobile/build/evidence/onb-2/how-it-works@100.png"
  ),
  ComparisonSpec(
    name: "home",
    sourceRectFromTop: NSRect(x: 495, y: 300, width: 165, height: 440),
    implementationPath: "\(workspace)/apps/mobile/build/evidence/nav-1/home@100.png"
  ),
  ComparisonSpec(
    name: "upload",
    sourceRectFromTop: NSRect(x: 665, y: 300, width: 165, height: 440),
    implementationPath: "\(workspace)/apps/mobile/build/evidence/doc-1/add-document@100.png"
  ),
  ComparisonSpec(
    name: "completion",
    sourceRectFromTop: NSRect(x: 550, y: 545, width: 165, height: 410),
    implementationPath: "\(workspace)/apps/mobile/build/evidence/del-1/completed@100.png"
  ),
]

func aspectFit(_ image: NSImage, in bounds: NSRect) -> NSRect {
  let scale = min(bounds.width / image.size.width, bounds.height / image.size.height)
  let size = NSSize(width: image.size.width * scale, height: image.size.height * scale)
  return NSRect(
    x: bounds.midX - size.width / 2,
    y: bounds.midY - size.height / 2,
    width: size.width,
    height: size.height
  )
}

for spec in specs {
  guard let implementation = NSImage(contentsOfFile: spec.implementationPath) else {
    fatalError("Could not open \(spec.implementationPath)")
  }

  let source = NSImage(size: spec.sourceRectFromTop.size)
  source.lockFocus()
  let sourceRect = NSRect(
    x: spec.sourceRectFromTop.minX,
    y: board.size.height - spec.sourceRectFromTop.maxY,
    width: spec.sourceRectFromTop.width,
    height: spec.sourceRectFromTop.height
  )
  board.draw(
    in: NSRect(origin: .zero, size: source.size),
    from: sourceRect,
    operation: .copy,
    fraction: 1
  )
  source.unlockFocus()

  let canvas = NSImage(size: NSSize(width: 1000, height: 900))
  canvas.lockFocus()
  NSColor.white.setFill()
  NSRect(origin: .zero, size: canvas.size).fill()

  let attributes: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 20, weight: .semibold),
    .foregroundColor: NSColor(calibratedRed: 14 / 255, green: 45 / 255, blue: 102 / 255, alpha: 1),
  ]
  "REFERENCE".draw(at: NSPoint(x: 40, y: 855), withAttributes: attributes)
  "IMPLEMENTATION".draw(at: NSPoint(x: 540, y: 855), withAttributes: attributes)

  let left = NSRect(x: 20, y: 20, width: 460, height: 810)
  let right = NSRect(x: 520, y: 20, width: 460, height: 810)
  source.draw(
    in: aspectFit(source, in: left),
    from: NSRect(origin: .zero, size: source.size),
    operation: .copy,
    fraction: 1
  )
  implementation.draw(
    in: aspectFit(implementation, in: right),
    from: NSRect(origin: .zero, size: implementation.size),
    operation: .copy,
    fraction: 1
  )
  canvas.unlockFocus()

  guard
    let tiff = canvas.tiffRepresentation,
    let bitmap = NSBitmapImageRep(data: tiff),
    let png = bitmap.representation(using: .png, properties: [:])
  else {
    fatalError("Could not encode comparison")
  }
  try png.write(to: URL(fileURLWithPath: "\(outputDirectory)/\(spec.name)-side-by-side.png"))
}
