import { decodePDFRawStream, PDFArray, PDFRawStream, type PDFPage } from "pdf-lib"

/**
 * Where the frame sits on a page the reader is looking at.
 *
 * pdf-lib draws in default user space. `/Rotate` turns that space clockwise
 * when the page is displayed, and a CropBox can start away from the origin.
 * The frame is measured in the displayed page — header at the visual top,
 * seal at the visual bottom — and this view maps those rectangles back.
 */

export type UserRect = { x: number; y: number; width: number; height: number }

export type PageFrameView = {
	crop: UserRect
	rotation: 0 | 90 | 180 | 270
	visualWidth: number
	visualHeight: number
	/** Visual point → user point. `cm` arguments, `[a b c d e f]`. */
	matrix: [number, number, number, number, number, number]
	/**
	 * Displayed space is already user space.
	 *
	 * No transform is emitted, so an upright page with a CropBox at the origin
	 * keeps the operators the frame has always written.
	 */
	identity: boolean
}

export function pageFrameView(page: PDFPage): PageFrameView {
	const crop = page.getCropBox()
	const angle = ((page.getRotation().angle % 360) + 360) % 360
	const rotation: 0 | 90 | 180 | 270 = angle === 90 || angle === 180 || angle === 270 ? angle : 0
	const swapped = rotation === 90 || rotation === 270
	const visualWidth = swapped ? crop.height : crop.width
	const visualHeight = swapped ? crop.width : crop.height
	const matrix = visualMatrix(crop, rotation)
	const media = page.getMediaBox()
	const identity =
		rotation === 0 &&
		Math.abs(crop.x) < 0.01 &&
		Math.abs(crop.y) < 0.01 &&
		Math.abs(crop.width - media.width) < 0.01 &&
		Math.abs(crop.height - media.height) < 0.01
	return { crop, rotation, visualWidth, visualHeight, matrix, identity }
}

function visualMatrix(crop: UserRect, rotation: 0 | 90 | 180 | 270): PageFrameView["matrix"] {
	if (rotation === 90) return [0, 1, -1, 0, crop.x + crop.width, crop.y]
	if (rotation === 180) return [-1, 0, 0, -1, crop.x + crop.width, crop.y + crop.height]
	if (rotation === 270) return [0, -1, 1, 0, crop.x, crop.y + crop.height]
	return [1, 0, 0, 1, crop.x, crop.y]
}

function apply(matrix: PageFrameView["matrix"], x: number, y: number): [number, number] {
	return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]]
}

/** Axis-aligned user-space bounds of a rectangle measured on the displayed page. */
export function mapVisualRect(rect: UserRect, matrix: PageFrameView["matrix"]): UserRect {
	const corners = [
		apply(matrix, rect.x, rect.y),
		apply(matrix, rect.x + rect.width, rect.y),
		apply(matrix, rect.x, rect.y + rect.height),
		apply(matrix, rect.x + rect.width, rect.y + rect.height),
	]
	const xs = corners.map(point => point[0])
	const ys = corners.map(point => point[1])
	const minX = Math.min(...xs)
	const minY = Math.min(...ys)
	return {
		x: minX,
		y: minY,
		width: Math.max(...xs) - minX,
		height: Math.max(...ys) - minY,
	}
}

export function rectsOverlap(a: UserRect, b: UserRect): boolean {
	return (
		a.x < b.x + b.width - 0.5 &&
		a.x + a.width > b.x + 0.5 &&
		a.y < b.y + b.height - 0.5 &&
		a.y + a.height > b.y + 0.5
	)
}

/**
 * Painted content on the page, in user space, before the frame is added.
 *
 * Clip paths are ignored: a CropBox-sized clip is not ink. A stream that
 * cannot be read returns null, and the caller keeps the margin placement
 * rather than refusing the page.
 */
/** Painted marks on the page, before the frame is added. One rect per mark. */
export function contentPieces(page: PDFPage): UserRect[] {
	try {
		const contents = page.node.Contents()
		if (!contents) return []
		const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
		const media = page.getMediaBox()
		const painted: UserRect[] = []
		for (const ref of refs) {
			const stream = page.doc.context.lookup(ref)
			const source = contentStreamText(stream)
			if (source === null) continue
			painted.push(...paintedRects(source, media))
		}
		return painted
	} catch {
		return []
	}
}

export function contentBounds(page: PDFPage): UserRect | null {
	return unionRects(contentPieces(page))
}

type Token =
	| { kind: "num"; value: number }
	| { kind: "op"; value: string }
	| { kind: "str"; length: number }

function contentStreamText(stream: unknown): string | null {
	if (stream instanceof PDFRawStream) {
		return Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
	}
	if (
		stream !== null &&
		typeof stream === "object" &&
		"getContentsString" in stream &&
		typeof stream.getContentsString === "function"
	) {
		return stream.getContentsString()
	}
	return null
}

function tokenize(content: string): Token[] {
	const tokens: Token[] = []
	let index = 0
	while (index < content.length) {
		const char = content[index]!
		if (char === " " || char === "\n" || char === "\r" || char === "\t" || char === "\f") {
			index += 1
			continue
		}
		if (char === "%") {
			while (index < content.length && content[index] !== "\n") index += 1
			continue
		}
		if (char === "(") {
			index += 1
			let depth = 1
			let length = 0
			while (index < content.length && depth > 0) {
				if (content[index] === "\\") {
					index += 2
					length += 1
					continue
				}
				if (content[index] === "(") depth += 1
				else if (content[index] === ")") depth -= 1
				if (depth > 0) length += 1
				index += 1
			}
			tokens.push({ kind: "str", length })
			continue
		}
		if (char === "<") {
			index += 1
			if (content[index] === "<") {
				index += 1
				continue
			}
			const start = index
			while (index < content.length && content[index] !== ">") index += 1
			tokens.push({ kind: "str", length: Math.max(0, Math.floor((index - start) / 2)) })
			index += 1
			continue
		}
		if (char === "[" || char === "]") {
			index += 1
			continue
		}
		if (char === "/") {
			index += 1
			while (index < content.length && !/[\s<>[\]()/%]/.test(content[index]!)) index += 1
			continue
		}
		if (char === "+" || char === "-" || char === "." || (char >= "0" && char <= "9")) {
			const start = index
			index += 1
			while (index < content.length && /[0-9.]/.test(content[index]!)) index += 1
			const value = Number(content.slice(start, index))
			if (Number.isFinite(value)) tokens.push({ kind: "num", value })
			continue
		}
		const start = index
		while (index < content.length && /[A-Za-z*'"]/.test(content[index]!)) index += 1
		if (index === start) {
			index += 1
			continue
		}
		tokens.push({ kind: "op", value: content.slice(start, index) })
	}
	return tokens
}

type Matrix = [number, number, number, number, number, number]

function multiply(current: Matrix, operand: Matrix): Matrix {
	const [a, b, c, d, e, f] = current
	const [A, B, C, D, E, F] = operand
	return [
		a * A + c * B,
		b * A + d * B,
		a * C + c * D,
		b * C + d * D,
		a * E + c * F + e,
		b * E + d * F + f,
	]
}

function paintedRects(content: string, page: UserRect): UserRect[] {
	const tokens = tokenize(content)
	const rects: UserRect[] = []
	const stack: Matrix[] = []
	let ctm: Matrix = [1, 0, 0, 1, 0, 0]
	const nums: number[] = []
	let lastString = 0
	let fontSize = 12
	let textX = 0
	let textY = 0
	let fill = [0, 0, 0]
	const path: Array<[number, number]> = []
	const take = (count: number) => nums.splice(nums.length - count, count)

	const commitPath = (paint: boolean) => {
		if (paint && path.length > 0) {
			const user = path.map(point => apply(ctm, point[0], point[1]))
			const xs = user.map(point => point[0])
			const ys = user.map(point => point[1])
			const minX = Math.min(...xs)
			const minY = Math.min(...ys)
			const rect = {
				x: minX,
				y: minY,
				width: Math.max(...xs) - minX,
				height: Math.max(...ys) - minY,
			}
			// A page-sized white fill is the background, not ink in the margin.
			const coversPage = rect.width >= page.width * 0.9 && rect.height >= page.height * 0.9
			const white = fill.every(channel => channel >= 0.95)
			if (!(coversPage && white)) rects.push(rect)
		}
		path.length = 0
	}

	for (const token of tokens) {
		if (token.kind === "num") {
			nums.push(token.value)
			continue
		}
		if (token.kind === "str") {
			lastString = token.length
			nums.length = 0
			continue
		}
		const op = token.value
		if (op === "q") stack.push(ctm)
		else if (op === "Q") ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
		else if (op === "cm" && nums.length >= 6) {
			const [a, b, c, d, e, f] = take(6)
			ctm = multiply(ctm, [a!, b!, c!, d!, e!, f!])
		} else if (op === "m" && nums.length >= 2) {
			const [x, y] = take(2)
			path.push([x!, y!])
		} else if (op === "l" && nums.length >= 2) {
			const [x, y] = take(2)
			path.push([x!, y!])
		} else if (op === "c" && nums.length >= 6) {
			const points = take(6)
			path.push([points[0]!, points[1]!], [points[2]!, points[3]!], [points[4]!, points[5]!])
		} else if (op === "re" && nums.length >= 4) {
			const [x, y, width, height] = take(4)
			path.push([x!, y!], [x! + width!, y!], [x! + width!, y! + height!], [x!, y! + height!])
		} else if (op === "Tm" && nums.length >= 6) {
			const placed = take(6)
			textX = placed[4]!
			textY = placed[5]!
		} else if ((op === "Td" || op === "TD") && nums.length >= 2) {
			const [dx, dy] = take(2)
			textX += dx!
			textY += dy!
		} else if (op === "rg" && nums.length >= 3) {
			const [r, g, b] = take(3)
			fill = [r!, g!, b!]
		} else if (op === "g" && nums.length >= 1) {
			const [gray] = take(1)
			fill = [gray!, gray!, gray!]
		} else if (op === "k" && nums.length >= 4) {
			take(4)
			fill = [0, 0, 0]
		} else if (op === "Tf" && nums.length >= 1) {
			fontSize = take(1)[0] ?? fontSize
		} else if (op === "Tj" || op === "'" || op === '"') {
			const origin = apply(ctm, textX, textY)
			const width = Math.max(fontSize, lastString * fontSize * 0.5)
			rects.push({ x: origin[0], y: origin[1], width, height: fontSize })
		} else if (op === "Do") {
			const corners = [apply(ctm, 0, 0), apply(ctm, 1, 0), apply(ctm, 1, 1), apply(ctm, 0, 1)]
			const xs = corners.map(point => point[0])
			const ys = corners.map(point => point[1])
			const minX = Math.min(...xs)
			const minY = Math.min(...ys)
			rects.push({
				x: minX,
				y: minY,
				width: Math.max(...xs) - minX,
				height: Math.max(...ys) - minY,
			})
		} else if (
			op === "f" ||
			op === "F" ||
			op === "f*" ||
			op === "S" ||
			op === "B" ||
			op === "B*" ||
			op === "b" ||
			op === "b*"
		) {
			commitPath(true)
		} else if (op === "n" || op === "W" || op === "W*") {
			commitPath(false)
		}
		if (op !== "q" && op !== "Q") nums.length = 0
	}
	return rects
}

function unionRects(rects: UserRect[]): UserRect | null {
	const painted = rects.filter(rect => rect.width > 0.5 || rect.height > 0.5)
	if (painted.length === 0) return null
	const minX = Math.min(...painted.map(rect => rect.x))
	const minY = Math.min(...painted.map(rect => rect.y))
	const maxX = Math.max(...painted.map(rect => rect.x + rect.width))
	const maxY = Math.max(...painted.map(rect => rect.y + rect.height))
	return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
