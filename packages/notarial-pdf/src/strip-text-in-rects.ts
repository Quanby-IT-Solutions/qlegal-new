import { deflateSync, inflateSync } from "node:zlib"
import { decodePDFRawStream, PDFArray, PDFName, PDFRawStream, PDFRef, type PDFPage } from "pdf-lib"

import type { Rect } from "./certificate-layout.js"

/**
 * Drop text-showing operands whose origin sits in one of `rects`.
 *
 * A white rectangle hides that text on screen and leaves it in the content
 * stream. `pdftotext` and any operator walk still read it, so a preview date
 * painted over at the act would stay in the sealed file under the real one.
 * Blanking the operand removes the preview string. The act then draws its own.
 *
 * The hit test is the text origin, not the run's far end. A jurat draws the
 * date in its slot and the words beside that slot as other runs; a run that
 * merely reaches into the slot stays, and the slot's own run is the one that
 * goes. Clause layouts draw the date inside the opening and closing bodies,
 * so those whole runs are inside the rect and are removed with it. The act
 * redraws the clause.
 */
export function stripTextShowingInRects(content: string, rects: readonly Rect[]): string {
	if (rects.length === 0 || content.length === 0) return content

	const replacements: Array<{ start: number; end: number }> = []
	const stack: TextState[] = []
	let state = freshState()
	let inText = false
	const operands: Token[] = []

	let index = 0
	while (index < content.length) {
		const code = content.charCodeAt(index)
		if (isWhitespace(code)) {
			index += 1
			continue
		}
		if (code === 0x25) {
			index += 1
			while (
				index < content.length &&
				content.charCodeAt(index) !== 0x0a &&
				content.charCodeAt(index) !== 0x0d
			) {
				index += 1
			}
			continue
		}

		const token = readToken(content, index)
		if (!token) break
		index = token.end
		if (token.kind === "op") {
			applyOperator(token, operands, {
				get state() {
					return state
				},
				set state(next) {
					state = next
				},
				get inText() {
					return inText
				},
				set inText(next) {
					inText = next
				},
				stack,
				rects,
				replacements,
			})
			operands.length = 0
		} else {
			operands.push(token)
		}
	}

	if (replacements.length === 0) return content
	let out = content
	for (const range of replacements.sort((a, b) => b.start - a.start)) {
		out = `${out.slice(0, range.start)}()${out.slice(range.end)}`
	}
	return out
}

/**
 * Rewrite each existing content stream of `page` so text inside `rects` is gone.
 *
 * Later draws append a new stream. Stripping first leaves that new stream as
 * the only copy of the act's date, stamp, and IP line.
 */
export function stripTextInPageRects(page: PDFPage, rects: readonly Rect[]): void {
	if (rects.length === 0) return
	const contents = page.node.Contents()
	if (!contents) return
	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	for (const ref of refs) {
		if (!(ref instanceof PDFRef)) continue
		const stream = page.doc.context.lookup(ref)
		if (!stream || typeof stream !== "object") continue
		const decoded =
			stream instanceof PDFRawStream ? decodeStream(stream) : contentStreamText(stream)
		if (!decoded) continue
		const stripped = stripTextShowingInRects(decoded, rects)
		if (stripped === decoded) continue
		if (stream instanceof PDFRawStream) {
			const bytes = deflateSync(Buffer.from(stripped, "latin1"))
			const dict = page.doc.context.obj({ Filter: PDFName.of("FlateDecode") })
			page.doc.context.assign(ref, PDFRawStream.of(dict, bytes))
			continue
		}
		replaceContentStreamOperators(stream, stripped)
	}
}

type Matrix = [number, number, number, number, number, number]

type TextState = { ctm: Matrix; tm: Matrix; leading: number }

type Token = {
	kind: "num" | "str" | "name" | "array" | "op"
	start: number
	end: number
	/** Operator spelling (`Tj`, `Tm`, `q`). Absent on operands. */
	text?: string
	value?: number
	strings?: Array<{ start: number; end: number }>
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

function freshState(): TextState {
	return { ctm: [...IDENTITY] as Matrix, tm: [...IDENTITY] as Matrix, leading: 0 }
}

function cloneState(state: TextState): TextState {
	return {
		ctm: [...state.ctm] as Matrix,
		tm: [...state.tm] as Matrix,
		leading: state.leading,
	}
}

function isWhitespace(code: number): boolean {
	return (
		code === 0x00 ||
		code === 0x09 ||
		code === 0x0a ||
		code === 0x0c ||
		code === 0x0d ||
		code === 0x20
	)
}

function apply(matrix: Matrix, x: number, y: number): [number, number] {
	return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]]
}

function multiply(left: Matrix, right: Matrix): Matrix {
	const [a1, b1, c1, d1, e1, f1] = left
	const [a2, b2, c2, d2, e2, f2] = right
	return [
		a1 * a2 + c1 * b2,
		b1 * a2 + d1 * b2,
		a1 * c2 + c1 * d2,
		b1 * c2 + d1 * d2,
		a1 * e2 + c1 * f2 + e1,
		b1 * e2 + d1 * f2 + f1,
	]
}

function translateText(tm: Matrix, tx: number, ty: number): Matrix {
	const [a, b, c, d, e, f] = tm
	return [a, b, c, d, a * tx + c * ty + e, b * tx + d * ty + f]
}

function originInside(state: TextState, rects: readonly Rect[]): boolean {
	const [x, y] = apply(state.ctm, state.tm[4], state.tm[5])
	return rects.some(
		rect =>
			x >= rect.x - 0.75 &&
			x <= rect.x + rect.width + 0.75 &&
			y >= rect.y - 0.75 &&
			y <= rect.y + rect.height + 0.75
	)
}

type ApplyContext = {
	state: TextState
	inText: boolean
	stack: TextState[]
	rects: readonly Rect[]
	replacements: Array<{ start: number; end: number }>
}

function applyOperator(token: Token, operands: Token[], ctx: ApplyContext): void {
	const name = tokenName(token)
	if (name === "q") {
		ctx.stack.push(cloneState(ctx.state))
		return
	}
	if (name === "Q") {
		ctx.state = ctx.stack.pop() ?? ctx.state
		return
	}
	if (name === "cm") {
		const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = numbers(operands, 6)
		ctx.state = {
			...ctx.state,
			ctm: multiply([a, b, c, d, e, f], ctx.state.ctm),
		}
		return
	}
	if (name === "BT") {
		ctx.inText = true
		ctx.state = { ...ctx.state, tm: [...IDENTITY] as Matrix }
		return
	}
	if (name === "ET") {
		ctx.inText = false
		return
	}
	if (name === "Tm") {
		const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = numbers(operands, 6)
		ctx.state = { ...ctx.state, tm: [a, b, c, d, e, f] }
		return
	}
	if (name === "Td" || name === "TD") {
		const [tx = 0, ty = 0] = numbers(operands, 2)
		ctx.state = {
			...ctx.state,
			tm: translateText(ctx.state.tm, tx, ty),
			leading: name === "TD" ? ty : ctx.state.leading,
		}
		return
	}
	if (name === "TL") {
		const [leading = 0] = numbers(operands, 1)
		ctx.state = { ...ctx.state, leading }
		return
	}
	if (name === "T*") {
		ctx.state = {
			...ctx.state,
			tm: translateText(ctx.state.tm, 0, -ctx.state.leading),
		}
		return
	}
	if (!ctx.inText) return
	if (name === "'" || name === '"') {
		ctx.state = {
			...ctx.state,
			tm: translateText(ctx.state.tm, 0, -ctx.state.leading),
		}
	}
	if (name === "Tj" || name === "TJ" || name === "'" || name === '"') {
		if (!originInside(ctx.state, ctx.rects)) return
		for (const operand of operands) {
			if (operand.kind === "str") ctx.replacements.push(operand)
			if (operand.kind === "array") {
				for (const piece of operand.strings ?? []) ctx.replacements.push(piece)
			}
		}
	}
}

function numbers(operands: Token[], count: number): number[] {
	const values = operands.filter(token => token.kind === "num").map(token => token.value ?? 0)
	const taken = values.slice(Math.max(0, values.length - count))
	while (taken.length < count) taken.unshift(0)
	return taken
}

function tokenName(token: Token): string {
	return token.text ?? ""
}

function readToken(content: string, start: number): Token | null {
	const code = content.charCodeAt(start)
	if (code === 0x28) return readLiteral(content, start)
	if (code === 0x3c) {
		if (content.charCodeAt(start + 1) === 0x3c) return readDict(content, start)
		return readHex(content, start)
	}
	if (code === 0x5b) return readArray(content, start)
	if (code === 0x2f) return readName(content, start)
	if (isNumberStart(content, start)) return readNumber(content, start)
	return readOperator(content, start)
}

function readLiteral(content: string, start: number): Token {
	let index = start + 1
	let depth = 1
	while (index < content.length && depth > 0) {
		const code = content.charCodeAt(index)
		if (code === 0x5c) {
			index += 2
			continue
		}
		if (code === 0x28) depth += 1
		else if (code === 0x29) depth -= 1
		index += 1
	}
	return { kind: "str", start, end: index }
}

function readHex(content: string, start: number): Token {
	let index = start + 1
	while (index < content.length && content.charCodeAt(index) !== 0x3e) index += 1
	if (index < content.length) index += 1
	return { kind: "str", start, end: index }
}

function readDict(content: string, start: number): Token {
	let index = start + 2
	let depth = 1
	while (index < content.length && depth > 0) {
		if (content.startsWith("<<", index)) {
			depth += 1
			index += 2
			continue
		}
		if (content.startsWith(">>", index)) {
			depth -= 1
			index += 2
			continue
		}
		const nested = readToken(content, skipWhitespace(content, index))
		if (!nested || nested.end <= index) break
		index = nested.end
	}
	return { kind: "name", start, end: index }
}

function readArray(content: string, start: number): Token {
	let index = start + 1
	const strings: Array<{ start: number; end: number }> = []
	while (index < content.length && content.charCodeAt(index) !== 0x5d) {
		if (isWhitespace(content.charCodeAt(index))) {
			index += 1
			continue
		}
		const nested = readToken(content, index)
		if (!nested || nested.end <= index) break
		if (nested.kind === "str") strings.push({ start: nested.start, end: nested.end })
		index = nested.end
	}
	if (index < content.length && content.charCodeAt(index) === 0x5d) index += 1
	return { kind: "array", start, end: index, strings }
}

function readName(content: string, start: number): Token {
	let index = start + 1
	while (index < content.length && !isDelimiter(content.charCodeAt(index))) index += 1
	return { kind: "name", start, end: index }
}

function readNumber(content: string, start: number): Token {
	const match = /^[+-]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?/.exec(content.slice(start))
	const raw = match?.[0] ?? content.slice(start, start + 1)
	return { kind: "num", start, end: start + raw.length, value: Number(raw) }
}

function readOperator(content: string, start: number): Token {
	const code = content.charCodeAt(start)
	if (code === 0x27 || code === 0x22) {
		return { kind: "op", start, end: start + 1, text: content.slice(start, start + 1) }
	}
	let index = start + 1
	while (index < content.length && isOperatorChar(content.charCodeAt(index))) index += 1
	return { kind: "op", start, end: index, text: content.slice(start, index) }
}

function isNumberStart(content: string, index: number): boolean {
	const code = content.charCodeAt(index)
	if (code >= 0x30 && code <= 0x39) return true
	if (code === 0x2e) {
		const next = content.charCodeAt(index + 1)
		return next >= 0x30 && next <= 0x39
	}
	if (code === 0x2b || code === 0x2d) {
		const next = content.charCodeAt(index + 1)
		return (next >= 0x30 && next <= 0x39) || next === 0x2e
	}
	return false
}

function isOperatorChar(code: number): boolean {
	return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || code === 0x2a
}

function isDelimiter(code: number): boolean {
	return (
		isWhitespace(code) ||
		code === 0x25 ||
		code === 0x28 ||
		code === 0x29 ||
		code === 0x2f ||
		code === 0x3c ||
		code === 0x3e ||
		code === 0x5b ||
		code === 0x5d ||
		code === 0x7b ||
		code === 0x7d
	)
}

function skipWhitespace(content: string, index: number): number {
	let cursor = index
	while (cursor < content.length && isWhitespace(content.charCodeAt(cursor))) cursor += 1
	return cursor
}

/**
 * pdf-lib keeps a page's unsaved draws as a content stream of operator objects.
 * A loaded file is a raw stream instead. Both have to lose the preview runs.
 */
function contentStreamText(stream: object): string {
	if (!("getContentsString" in stream) || typeof stream.getContentsString !== "function") return ""
	try {
		return String(stream.getContentsString())
	} catch {
		return ""
	}
}

/**
 * One stand-in operator whose bytes are the stripped stream.
 *
 * The page keeps appending to this same operator list. Replacing the list
 * with the stripped source, then letting the act push its own operators,
 * leaves the preview strings out of the file.
 */
function replaceContentStreamOperators(stream: object, stripped: string): void {
	if (!("operators" in stream) || !Array.isArray(stream.operators)) return
	const operator = {
		toString() {
			return stripped
		},
		sizeInBytes() {
			return stripped.length
		},
		copyBytesInto(buffer: Uint8Array, offset: number) {
			for (let index = 0; index < stripped.length; index += 1) {
				buffer[offset + index] = stripped.charCodeAt(index) & 0xff
			}
			return stripped.length
		},
		clone() {
			return operator
		},
	}
	stream.operators.length = 0
	stream.operators.push(operator)
	if (
		"contentsCache" in stream &&
		stream.contentsCache &&
		typeof stream.contentsCache === "object"
	) {
		const cache = stream.contentsCache as { invalidate?: () => void }
		cache.invalidate?.()
	}
}

function decodeStream(stream: PDFRawStream): string {
	try {
		return Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
	} catch {
		const raw = Buffer.from(stream.contents)
		try {
			return inflateSync(raw).toString("latin1")
		} catch {
			return raw.toString("latin1")
		}
	}
}
