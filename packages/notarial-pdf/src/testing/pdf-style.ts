import { inflateSync } from "node:zlib"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFName,
	PDFRawStream,
	PDFRef,
} from "pdf-lib"

/**
 * What a PDF page actually DRAWS, measured rather than asserted.
 *
 * ## Why this exists
 *
 * The certificate's typography is supposed to match a reference artifact
 * (`affidavit of loss unencrypted.pdf`, page 2). Every previous attempt to
 * match it compared our constants against a reading of the reference, which is
 * how the drift got in: the reference is LibreOffice output and carries its
 * font sizes in the TEXT MATRIX, not in the `Tf` operand, so scraping `Tf`
 * reports `1` for everything and a human eyeballing the numbers concludes the
 * sizes already agree.
 *
 * Worse, that page draws inside a scaled, y-flipped coordinate system — its
 * content opens with `.24 0 0 -.24 0 842.88 cm` over a 2481x3509 space — so a
 * raw `Tm` translate is four times the page coordinate and upside down. Both
 * facts are invisible to a regex.
 *
 * So this interprets the content stream properly: a graphics-state stack, the
 * CTM, the text matrix and the line matrix, resolved against the page's own
 * `/Font` resource map. It reports what a reader SEES — device-space position
 * and effective point size — for the reference and for our own renderer
 * alike, which is the only basis on which the two can be compared.
 *
 * ## Test-only
 *
 * A deliberately partial interpreter: enough of the operator set to measure
 * text runs and rectangles, and nothing else. It does not render, does not
 * handle rotated text beyond reporting its scale, and ignores clipping. It is
 * not a PDF library and must never be imported by production code.
 */

/** 2x3 affine, in PDF order: [a b c d e f]. */
export type Matrix = [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

function multiply(m: Matrix, n: Matrix): Matrix {
	// m applied first, then n — i.e. `cm` semantics: new = m x CTM.
	return [
		m[0] * n[0] + m[1] * n[2],
		m[0] * n[1] + m[1] * n[3],
		m[2] * n[0] + m[3] * n[2],
		m[2] * n[1] + m[3] * n[3],
		m[4] * n[0] + m[5] * n[2] + n[4],
		m[4] * n[1] + m[5] * n[3] + n[5],
	]
}

function apply(m: Matrix, x: number, y: number): [number, number] {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/** Vertical scale of a matrix — what multiplies a font's point size. */
function verticalScale(m: Matrix): number {
	return Math.hypot(m[2], m[3])
}

/** One show-text operator, as it lands on the page. */
export type TextRun = {
	text: string
	/**
	 * The font's BaseFont name, normalised to its metric-compatible standard.
	 *
	 * The reference embeds `NimbusRoman-Regular`/`-Bold` and
	 * `NimbusSans-Regular`/`-Bold`, which are the URW clones of Times and
	 * Helvetica and share their metrics exactly — so a `Times-Roman` we draw
	 * and a `NimbusRoman-Regular` it draws are the same typeface at the same
	 * width. Reported under the standard name so the two are comparable
	 * without every call site knowing that.
	 */
	font: string
	/** Raw BaseFont, before normalisation. Kept for diagnosis. */
	rawFont: string
	bold: boolean
	serif: boolean
	/** Effective point size: the `Tf` operand scaled by the text matrix and CTM. */
	size: number
	/** Baseline origin in device space (points, y up from the page bottom). */
	x: number
	y: number
}

/** One painted rectangle — a border, a rule, or a fill. */
export type StyleRect = {
	x: number
	y: number
	width: number
	height: number
	/** Device-space stroke width. Zero for a fill-only path. */
	lineWidth: number
	stroked: boolean
	filled: boolean
	/**
	 * Greyscale of the paint, 0 = black and 1 = white.
	 *
	 * Needed to tell a visible rule from an invisible one. LibreOffice draws
	 * table borders as thin FILLED rectangles rather than strokes, and it draws
	 * a white background block behind each frame — so without the colour, a
	 * container's backdrop and its border look like the same kind of object.
	 */
	grey: number
}

export type PageStyle = {
	runs: TextRun[]
	rects: StyleRect[]
}

/**
 * Map an embedded BaseFont to the standard font it shares metrics with.
 *
 * Subset prefixes (`ABCDEF+`) are stripped first: every embedded subset in the
 * reference carries one, and it says nothing about the typeface.
 */
export function normaliseFontName(baseFont: string): {
	font: string
	bold: boolean
	serif: boolean
} {
	const name = baseFont.replace(/^[A-Z]{6}\+/, "")
	const bold = /bold|[-,]bd\b/i.test(name)
	const italic = /italic|oblique/i.test(name)
	const serif = /nimbusroman|times|roman|georgia|serif|minion/i.test(name) && !/sans/i.test(name)

	const family = serif ? "Times" : "Helvetica"
	const suffix = bold && italic ? "-BoldOblique" : bold ? "-Bold" : italic ? "-Oblique" : ""
	return { font: `${family}${suffix}`, bold, serif }
}

/** Decode every content stream of one page into a single operator string. */
function pageContent(pdf: PDFDocument, pageIndex: number): string {
	const page = pdf.getPage(pageIndex)
	const contents = page.node.Contents()
	if (!contents) return ""

	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	const parts: string[] = []
	for (const ref of refs) {
		const stream = ref instanceof PDFRef ? pdf.context.lookup(ref) : ref
		if (!(stream instanceof PDFRawStream)) continue
		try {
			parts.push(Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"))
		} catch {
			// Not a filter pdf-lib decodes. Try raw inflate, then the bytes.
			const raw = Buffer.from(stream.contents)
			try {
				parts.push(inflateSync(raw).toString("latin1"))
			} catch {
				parts.push(raw.toString("latin1"))
			}
		}
	}
	return parts.join("\n")
}

/**
 * `/F1 -> { base, twoByte }` for one page, following its resource dict.
 *
 * `twoByte` is the difference between reading "SIMON SIMONE" and reading
 * "IO IOE". A hex string in a content stream is a sequence of CHARACTER
 * CODES, and how many bytes each code takes is a property of the font, not of
 * the string: a Type0/CID font (what the reference embeds) uses two, a simple
 * font (what pdf-lib writes) uses one. Guessing from the string's length —
 * the first version divided by four whenever the length allowed it — silently
 * drops every other glyph of any even-length run from a simple font.
 */
function fontMap(
	pdf: PDFDocument,
	pageIndex: number
): Map<string, { base: string; twoByte: boolean }> {
	const out = new Map<string, { base: string; twoByte: boolean }>()
	const resources = pdf.getPage(pageIndex).node.Resources()
	const fonts = resources?.lookupMaybe(PDFName.of("Font"), PDFDict)
	if (!fonts) return out

	for (const [key, value] of fonts.entries()) {
		const dict = value instanceof PDFRef ? pdf.context.lookup(value) : value
		if (!(dict instanceof PDFDict)) continue

		// A Type0 font's metrics live on its descendant; the BaseFont on either
		// names the same typeface, so the parent's is enough when present.
		const subtype = dict.lookupMaybe(PDFName.of("Subtype"), PDFName)?.asString()
		const twoByte = subtype === "/Type0"
		let base = dict.lookupMaybe(PDFName.of("BaseFont"), PDFName)?.asString()
		if (!base) {
			const descendants = dict.lookupMaybe(PDFName.of("DescendantFonts"), PDFArray)
			const first = descendants?.get(0)
			const child = first instanceof PDFRef ? pdf.context.lookup(first) : first
			if (child instanceof PDFDict) {
				base = child.lookupMaybe(PDFName.of("BaseFont"), PDFName)?.asString()
			}
		}
		out.set(key.asString().replace(/^\//, ""), {
			base: (base ?? "/Unknown").replace(/^\//, ""),
			twoByte,
		})
	}
	return out
}

/** Tokens: numbers, names, strings, arrays and operators. */
type Token = {
	kind: "num" | "name" | "str" | "hex" | "op" | "arr"
	value: string
	num?: number
}

function tokenize(content: string): Token[] {
	const tokens: Token[] = []
	let i = 0
	const length = content.length

	while (i < length) {
		const char = content[i]!
		if (char === "%") {
			while (i < length && content[i] !== "\n") i++
			continue
		}
		if (/\s/.test(char)) {
			i++
			continue
		}
		if (char === "/") {
			let j = i + 1
			while (j < length && !/[\s/[\]()<>]/.test(content[j]!)) j++
			tokens.push({ kind: "name", value: content.slice(i + 1, j) })
			i = j
			continue
		}
		if (char === "(") {
			// Literal string, with balanced parens and backslash escapes.
			let j = i + 1
			let depth = 1
			let out = ""
			while (j < length && depth > 0) {
				const c = content[j]!
				if (c === "\\") {
					const next = content[j + 1]
					if (next === undefined) break
					if (/[0-7]/.test(next)) {
						let oct = ""
						let k = j + 1
						while (k < length && oct.length < 3 && /[0-7]/.test(content[k]!)) {
							oct += content[k]!
							k++
						}
						out += String.fromCharCode(Number.parseInt(oct, 8))
						j = k
						continue
					}
					const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }
					out += map[next] ?? next
					j += 2
					continue
				}
				if (c === "(") depth++
				if (c === ")") {
					depth--
					if (depth === 0) break
				}
				out += c
				j++
			}
			tokens.push({ kind: "str", value: out })
			i = j + 1
			continue
		}
		if (char === "<" && content[i + 1] !== "<") {
			// Kept RAW. Only the font in force at the show operator knows how
			// many bytes a code takes — see {@link fontMap}.
			const end = content.indexOf(">", i)
			tokens.push({
				kind: "hex",
				value: content.slice(i + 1, end < 0 ? length : end).replace(/\s+/g, ""),
			})
			i = end < 0 ? length : end + 1
			continue
		}
		if (char === "<") {
			// Inline dictionary — skipped wholesale; nothing measured needs one.
			const end = content.indexOf(">>", i)
			i = end < 0 ? length : end + 2
			continue
		}
		if (char === "[") {
			// A TJ array. Captured verbatim and re-tokenized by the TJ handler.
			let j = i + 1
			let depth = 1
			while (j < length && depth > 0) {
				if (content[j] === "[") depth++
				if (content[j] === "]") depth--
				if (content[j] === "(") {
					// Skip a string so a bracket inside it does not close the array.
					let k = j + 1
					while (k < length) {
						if (content[k] === "\\") {
							k += 2
							continue
						}
						if (content[k] === ")") break
						k++
					}
					j = k
				}
				j++
			}
			tokens.push({ kind: "arr", value: content.slice(i + 1, j - 1) })
			i = j
			continue
		}
		if (/[-+.\d]/.test(char)) {
			let j = i
			while (j < length && /[-+.\deE]/.test(content[j]!)) j++
			const text = content.slice(i, j)
			const num = Number.parseFloat(text)
			tokens.push({ kind: "num", value: text, num: Number.isFinite(num) ? num : 0 })
			i = j
			continue
		}
		let j = i
		while (j < length && /[A-Za-z*'"0-9]/.test(content[j]!)) j++
		if (j === i) j = i + 1
		tokens.push({ kind: "op", value: content.slice(i, j) })
		i = j
	}
	return tokens
}

/**
 * Measure one page: every text run and every painted rectangle.
 *
 * Positions and sizes come back in DEVICE space — points from the page's
 * bottom-left, the coordinates a reader's ruler would give — regardless of
 * what coordinate system the producer chose to draw in.
 *
 * Async because `PDFDocument.load` is; pdf-lib has no synchronous parse.
 */
export async function measurePdfStyle(
	bytes: Uint8Array | Buffer,
	pageIndex = 0
): Promise<PageStyle> {
	const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: false })
	const fonts = fontMap(pdf, pageIndex)
	const content = pageContent(pdf, pageIndex)
	return interpret(content, fonts)
}

/** Measure every page of a document. */
export async function measurePdfStyleAllPages(bytes: Uint8Array | Buffer): Promise<PageStyle[]> {
	const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: false })
	return pdf.getPages().map((_page, index) => {
		const fonts = fontMap(pdf, index)
		return interpret(pageContent(pdf, index), fonts)
	})
}

type GraphicsState = { ctm: Matrix; lineWidth: number; fill: number; stroke: number }

/** Decode a hex string at the byte width the font in force uses. */
function decodeHex(hex: string, twoByte: boolean): string {
	const step = twoByte ? 4 : 2
	let out = ""
	for (let k = 0; k + step - 1 < hex.length; k += step) {
		const code = Number.parseInt(hex.slice(k, k + step), 16)
		// A CID is not a character code, but every subset involved here maps
		// the Latin range onto itself, so the low byte is the character.
		out += String.fromCharCode(twoByte ? code & 0xff : code)
	}
	return out
}

function interpret(
	content: string,
	fonts: Map<string, { base: string; twoByte: boolean }>
): PageStyle {
	const tokens = tokenize(content)
	const runs: TextRun[] = []
	const rects: StyleRect[] = []

	let state: GraphicsState = { ctm: IDENTITY, lineWidth: 1, fill: 0, stroke: 0 }
	const stack: GraphicsState[] = []

	let textMatrix: Matrix = IDENTITY
	let lineMatrix: Matrix = IDENTITY
	let leading = 0
	let fontSize = 0
	let fontRes = ""

	/** Current path, as the points it has visited. */
	let path: Array<[number, number]> = []
	/** Earlier subpaths of the current path, closed off by a later `m`. */
	let subpaths: Array<Array<[number, number]>> = []
	let pendingRects: Array<{ x: number; y: number; width: number; height: number }> = []

	const operands: Token[] = []
	const twoByte = () => fonts.get(fontRes)?.twoByte ?? false
	const num = (back: number): number => {
		const token = operands[operands.length - back]
		return token?.num ?? 0
	}

	const paintPath = (stroked: boolean, filled: boolean) => {
		const emit = (x: number, y: number, width: number, height: number) => {
			const [x0, y0] = apply(state.ctm, x, y)
			const [x1, y1] = apply(state.ctm, x + width, y + height)
			rects.push({
				x: Math.min(x0, x1),
				y: Math.min(y0, y1),
				width: Math.abs(x1 - x0),
				height: Math.abs(y1 - y0),
				lineWidth: stroked ? state.lineWidth * verticalScale(state.ctm) : 0,
				stroked,
				filled,
				grey: stroked ? state.stroke : state.fill,
			})
		}

		for (const rect of pendingRects) emit(rect.x, rect.y, rect.width, rect.height)

		const emitPoints = (points: Array<[number, number]>) => {
			const xs = points.map(point => point[0])
			const ys = points.map(point => point[1])
			const width = Math.max(...xs) - Math.min(...xs)
			const height = Math.max(...ys) - Math.min(...ys)
			if (width > 0 || height > 0) emit(Math.min(...xs), Math.min(...ys), width, height)
		}

		// pdf-lib draws a rectangle as a four-point path rather than with `re`,
		// so our own output only appears if that shape is recognised too.
		if (filled && !stroked && subpaths.length > 0) {
			// One fill that holds several subpaths, the way the QR drawer paints all
			// of its dark modules. Each subpath is one rectangle of ink, so report
			// them one by one rather than as a single box around the whole symbol.
			for (const subpath of [...subpaths, path]) {
				if (subpath.length >= 4) emitPoints(subpath)
			}
		} else if (path.length + subpaths.length > 0) {
			const points = [...subpaths.flat(), ...path]
			if (points.length >= 4) emitPoints(points)
		}

		pendingRects = []
		path = []
		subpaths = []
	}

	const show = (text: string) => {
		if (!text) return
		const combined = multiply(textMatrix, state.ctm)
		const [x, y] = apply(combined, 0, 0)
		const base = fonts.get(fontRes)?.base ?? fontRes
		const { font, bold, serif } = normaliseFontName(base)
		runs.push({
			text,
			font,
			rawFont: base,
			bold,
			serif,
			// The whole point of the harness: the size a reader sees is the `Tf`
			// operand scaled by the text matrix AND the CTM. LibreOffice puts
			// the size in the matrix and `1` in the operand; pdf-lib does the
			// reverse. Both arrive here as the same number.
			size: fontSize * verticalScale(combined),
			x,
			y,
		})
		// NO synthetic advance. Computing one would need the font's real widths,
		// and a guess corrupts the measurement it is meant to help: the first
		// attempt advanced 0.5em per character and reported "JURAT" starting at
		// x=520 on a 595pt page. Runs between two matrix operators therefore
		// share an x, which is exactly right — they are one visual line, and
		// {@link groupRunsIntoLines} is what turns them back into one record.
	}

	for (const token of tokens) {
		if (token.kind !== "op") {
			operands.push(token)
			if (operands.length > 8) operands.shift()
			continue
		}

		switch (token.value) {
			case "q":
				stack.push({ ...state })
				break
			case "Q": {
				const popped = stack.pop()
				if (popped) state = popped
				break
			}
			case "cm":
				state = {
					...state,
					ctm: multiply([num(6), num(5), num(4), num(3), num(2), num(1)] as Matrix, state.ctm),
				}
				break
			case "w":
				state = { ...state, lineWidth: num(1) }
				break
			// Colour, reduced to greyscale: only "is this visible ink" matters.
			case "g":
				state = { ...state, fill: num(1) }
				break
			case "G":
				state = { ...state, stroke: num(1) }
				break
			case "rg":
				state = { ...state, fill: (num(3) + num(2) + num(1)) / 3 }
				break
			case "RG":
				state = { ...state, stroke: (num(3) + num(2) + num(1)) / 3 }
				break
			case "k":
				state = { ...state, fill: 1 - Math.min(1, (num(4) + num(3) + num(2)) / 3 + num(1)) }
				break
			case "K":
				state = { ...state, stroke: 1 - Math.min(1, (num(4) + num(3) + num(2)) / 3 + num(1)) }
				break
			case "BT":
				textMatrix = IDENTITY
				lineMatrix = IDENTITY
				break
			case "ET":
				break
			case "Tf":
				fontSize = num(1)
				fontRes = operands[operands.length - 2]?.value ?? fontRes
				break
			case "TL":
				leading = num(1)
				break
			case "Tm":
				textMatrix = [num(6), num(5), num(4), num(3), num(2), num(1)] as Matrix
				lineMatrix = textMatrix
				break
			case "Td":
				lineMatrix = multiply([1, 0, 0, 1, num(2), num(1)], lineMatrix)
				textMatrix = lineMatrix
				break
			case "TD":
				leading = -num(1)
				lineMatrix = multiply([1, 0, 0, 1, num(2), num(1)], lineMatrix)
				textMatrix = lineMatrix
				break
			case "T*":
				lineMatrix = multiply([1, 0, 0, 1, 0, -leading], lineMatrix)
				textMatrix = lineMatrix
				break
			case "Tj":
			case "'":
			case '"': {
				if (token.value !== "Tj") {
					lineMatrix = multiply([1, 0, 0, 1, 0, -leading], lineMatrix)
					textMatrix = lineMatrix
				}
				const last = operands[operands.length - 1]
				if (last?.kind === "str") show(last.value)
				if (last?.kind === "hex") show(decodeHex(last.value, twoByte()))
				break
			}
			case "TJ": {
				const array = operands[operands.length - 1]
				if (array?.kind === "arr") {
					for (const inner of tokenize(array.value)) {
						if (inner.kind === "str") show(inner.value)
						if (inner.kind === "hex") show(decodeHex(inner.value, twoByte()))
					}
				}
				break
			}
			case "re":
				pendingRects.push({ x: num(4), y: num(3), width: num(2), height: num(1) })
				break
			case "m":
				if (path.length > 0) subpaths.push(path)
				path = [[num(2), num(1)]]
				break
			case "l":
				path.push([num(2), num(1)])
				break
			case "c":
				path.push([num(2), num(1)])
				break
			case "h":
				break
			case "S":
			case "s":
				paintPath(true, false)
				break
			case "f":
			case "F":
			case "f*":
				paintPath(false, true)
				break
			case "B":
			case "B*":
			case "b":
			case "b*":
				paintPath(true, true)
				break
			case "n":
			case "W":
			case "W*":
				// A clip, not a paint. Drop the path so it is not attributed to
				// the next painting operator.
				pendingRects = []
				path = []
				subpaths = []
				break
			default:
				break
		}
		operands.length = 0
	}

	return { runs, rects }
}

/**
 * Merge the runs of one visual line into a single record.
 *
 * A producer is free to split a line across any number of show operators —
 * the reference splits "SUBSCRIBED" into "SUBS", "CR", "IBED" because its
 * subset encoding changes mid-word — and all of them share the line's baseline
 * and its starting x. Grouping on (font, size, baseline) and concatenating in
 * stream order recovers the line a reader sees, which is the unit the
 * correction table compares.
 *
 * `tolerance` is the baseline rounding: 0.5pt is tight enough to keep two
 * stacked lines apart and loose enough to survive a producer nudging a
 * baseline by a rounding error.
 */
export function groupRunsIntoLines(runs: TextRun[], tolerance = 0.5): TextRun[] {
	const lines: TextRun[] = []

	for (const run of runs) {
		const previous = lines[lines.length - 1]
		const sameLine =
			previous &&
			previous.font === run.font &&
			Math.abs(previous.size - run.size) < 0.01 &&
			Math.abs(previous.y - run.y) <= tolerance
		if (sameLine) {
			previous.text += run.text
			previous.x = Math.min(previous.x, run.x)
			continue
		}
		lines.push({ ...run })
	}

	return lines.filter(line => line.text.trim().length > 0)
}

/** Lines of one page, in stream order, trimmed. */
export async function measurePdfLines(
	bytes: Uint8Array | Buffer,
	pageIndex = 0
): Promise<{ lines: TextRun[]; rects: StyleRect[] }> {
	const style = await measurePdfStyle(bytes, pageIndex)
	return { lines: groupRunsIntoLines(style.runs), rects: style.rects }
}
