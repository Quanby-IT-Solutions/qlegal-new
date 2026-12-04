/**
 * A small, dependency-free reader for PDF object syntax (ISO 32000-1 §7.3), used to look at
 * trailer and signature dictionaries without loading the whole document. Shared by the web
 * (before upload) and the backend (on upload), so both reach the same verdict on the same bytes.
 *
 * It only reads; it never decrypts, inflates streams or rewrites anything.
 */

export type PdfName = { kind: "name"; value: string }
export type PdfRef = { kind: "ref"; num: number; gen: number }
export type PdfStringValue = { kind: "string"; bytes: Uint8Array; hex: boolean }
export type PdfArrayValue = { kind: "array"; items: PdfValue[] }
export type PdfDictValue = {
	kind: "dict"
	entries: Map<string, PdfValue>
	start: number
	end: number
}
export type PdfValue =
	| PdfName
	| PdfRef
	| PdfStringValue
	| PdfArrayValue
	| PdfDictValue
	| { kind: "number"; value: number }
	| { kind: "bool"; value: boolean }
	| { kind: "null" }
	| { kind: "keyword"; value: string }

const MAX_DEPTH = 32
const MAX_ITEMS = 20_000

/** One char per byte (Latin-1), so string offsets are byte offsets. */
export function pdfLatin1(bytes: Uint8Array, start = 0, end = bytes.length): string {
	const parts: string[] = []
	const CHUNK = 0x8000
	for (let at = start; at < end; at += CHUNK) {
		parts.push(String.fromCharCode(...bytes.subarray(at, Math.min(end, at + CHUNK))))
	}
	return parts.join("")
}

function isWhite(c: number): boolean {
	return c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00
}

function isDelimiter(c: number): boolean {
	return (
		c === 0x28 || // (
		c === 0x29 || // )
		c === 0x3c || // <
		c === 0x3e || // >
		c === 0x5b || // [
		c === 0x5d || // ]
		c === 0x7b || // {
		c === 0x7d || // }
		c === 0x2f || // /
		c === 0x25 // %
	)
}

class ParseError extends Error {}

class Reader {
	pos: number
	items = 0

	constructor(
		readonly text: string,
		start: number
	) {
		this.pos = start
	}

	private code(at = this.pos): number {
		return at < this.text.length ? this.text.charCodeAt(at) : -1
	}

	skipWhiteAndComments(): void {
		for (;;) {
			const c = this.code()
			if (c === -1) return
			if (isWhite(c)) {
				this.pos += 1
				continue
			}
			if (c === 0x25) {
				// comment to end of line
				while (this.pos < this.text.length) {
					const d = this.code()
					if (d === 0x0a || d === 0x0d) break
					this.pos += 1
				}
				continue
			}
			return
		}
	}

	private bump(): void {
		this.items += 1
		if (this.items > MAX_ITEMS) throw new ParseError("too many items")
	}

	value(depth: number): PdfValue {
		if (depth > MAX_DEPTH) throw new ParseError("too deep")
		this.bump()
		this.skipWhiteAndComments()
		const c = this.code()
		if (c === -1) throw new ParseError("unexpected end")
		if (c === 0x3c && this.code(this.pos + 1) === 0x3c) return this.dict(depth)
		if (c === 0x3c) return this.hexString()
		if (c === 0x28) return this.literalString()
		if (c === 0x5b) return this.array(depth)
		if (c === 0x2f) return this.name()
		if ((c >= 0x30 && c <= 0x39) || c === 0x2b || c === 0x2d || c === 0x2e) {
			return this.numberOrRef()
		}
		const word = this.regular()
		if (!word) throw new ParseError(`unexpected character ${c}`)
		if (word === "true") return { kind: "bool", value: true }
		if (word === "false") return { kind: "bool", value: false }
		if (word === "null") return { kind: "null" }
		return { kind: "keyword", value: word }
	}

	private regular(): string {
		const start = this.pos
		while (this.pos < this.text.length) {
			const c = this.code()
			if (isWhite(c) || isDelimiter(c)) break
			this.pos += 1
		}
		return this.text.slice(start, this.pos)
	}

	private name(): PdfName {
		this.pos += 1 // "/"
		const raw = this.regular()
		const value = raw.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) =>
			String.fromCharCode(parseInt(hex, 16))
		)
		return { kind: "name", value }
	}

	private numberOrRef(): PdfValue {
		const first = this.regular()
		const n = Number(first)
		if (!Number.isFinite(n)) throw new ParseError("bad number")
		if (/^\d+$/.test(first)) {
			const save = this.pos
			this.skipWhiteAndComments()
			const genText = this.regular()
			if (/^\d+$/.test(genText)) {
				this.skipWhiteAndComments()
				if (this.code() === 0x52 /* R */) {
					const after = this.code(this.pos + 1)
					if (after === -1 || isWhite(after) || isDelimiter(after)) {
						this.pos += 1
						return { kind: "ref", num: n, gen: Number(genText) }
					}
				}
			}
			this.pos = save
		}
		return { kind: "number", value: n }
	}

	private hexString(): PdfStringValue {
		const end = this.text.indexOf(">", this.pos + 1)
		if (end < 0) throw new ParseError("unterminated hex string")
		const digits = this.text.slice(this.pos + 1, end).replace(/[^0-9a-fA-F]/g, "")
		this.pos = end + 1
		const padded = digits.length % 2 === 1 ? `${digits}0` : digits
		const bytes = new Uint8Array(padded.length / 2)
		for (let i = 0; i < bytes.length; i += 1) {
			bytes[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16)
		}
		return { kind: "string", bytes, hex: true }
	}

	private literalString(): PdfStringValue {
		this.pos += 1 // "("
		const out: number[] = []
		let depth = 1
		while (this.pos < this.text.length) {
			const c = this.code()
			this.pos += 1
			if (c === 0x5c) {
				const e = this.code()
				this.pos += 1
				switch (e) {
					case 0x6e:
						out.push(0x0a)
						break
					case 0x72:
						out.push(0x0d)
						break
					case 0x74:
						out.push(0x09)
						break
					case 0x62:
						out.push(0x08)
						break
					case 0x66:
						out.push(0x0c)
						break
					case 0x0d:
						if (this.code() === 0x0a) this.pos += 1
						break
					case 0x0a:
						break
					default:
						if (e >= 0x30 && e <= 0x37) {
							let octal = e - 0x30
							for (let k = 0; k < 2; k += 1) {
								const d = this.code()
								if (d < 0x30 || d > 0x37) break
								octal = octal * 8 + (d - 0x30)
								this.pos += 1
							}
							out.push(octal & 0xff)
						} else if (e !== -1) {
							out.push(e)
						}
				}
				continue
			}
			if (c === 0x28) depth += 1
			if (c === 0x29) {
				depth -= 1
				if (depth === 0) return { kind: "string", bytes: Uint8Array.from(out), hex: false }
			}
			out.push(c & 0xff)
		}
		throw new ParseError("unterminated string")
	}

	private array(depth: number): PdfArrayValue {
		this.pos += 1 // "["
		const items: PdfValue[] = []
		for (;;) {
			this.skipWhiteAndComments()
			const c = this.code()
			if (c === -1) throw new ParseError("unterminated array")
			if (c === 0x5d) {
				this.pos += 1
				return { kind: "array", items }
			}
			items.push(this.value(depth + 1))
		}
	}

	dict(depth: number): PdfDictValue {
		const start = this.pos
		this.pos += 2 // "<<"
		const entries = new Map<string, PdfValue>()
		for (;;) {
			this.skipWhiteAndComments()
			const c = this.code()
			if (c === -1) throw new ParseError("unterminated dictionary")
			if (c === 0x3e && this.code(this.pos + 1) === 0x3e) {
				this.pos += 2
				return { kind: "dict", entries, start, end: this.pos }
			}
			if (c !== 0x2f) throw new ParseError("dictionary key is not a name")
			const key = this.name().value
			const value = this.value(depth + 1)
			// The first occurrence wins, as in most readers.
			if (!entries.has(key)) entries.set(key, value)
		}
	}
}

/** Parses the dictionary starting at `start` (which must point at `<<`, after optional space). */
export function parsePdfDictAt(text: string, start: number): PdfDictValue | null {
	try {
		const reader = new Reader(text, start)
		reader.skipWhiteAndComments()
		if (text.slice(reader.pos, reader.pos + 2) !== "<<") return null
		return reader.dict(0)
	} catch {
		return null
	}
}

const OBJ_HEADER = /^\s*(\d+)\s+(\d+)\s+obj\b/

/** The dictionary of the indirect object whose `N G obj` header starts at `offset`. */
export function parseObjectDictAt(text: string, offset: number): PdfDictValue | null {
	const head = OBJ_HEADER.exec(text.slice(offset, offset + 64))
	if (!head) return null
	return parsePdfDictAt(text, offset + head[0].length)
}

/**
 * The dictionary of object `num gen` as last written in the file (an incremental update
 * overrides earlier copies). Only objects written directly in the file body are found;
 * objects packed in object streams are compressed and return null.
 */
export function findIndirectObjectDict(text: string, num: number, gen = 0): PdfDictValue | null {
	const pattern = new RegExp(`(?<![0-9])${num}\\s+${gen}\\s+obj\\b`, "g")
	let lastHeader = -1
	for (const match of text.matchAll(pattern)) lastHeader = match.index
	if (lastHeader < 0) return null
	const at = text.indexOf("obj", lastHeader) + 3
	return parsePdfDictAt(text, at)
}

export function dictGet(dict: PdfDictValue | null | undefined, key: string): PdfValue | undefined {
	return dict?.entries.get(key)
}

export function asName(value: PdfValue | undefined): string | null {
	return value?.kind === "name" ? value.value : null
}

export function asNumber(value: PdfValue | undefined): number | null {
	return value?.kind === "number" ? value.value : null
}

/** A PDF text string: UTF-16BE with a BOM, UTF-8 with a BOM, or PDFDocEncoding (≈ Latin-1). */
export function asText(value: PdfValue | undefined): string | null {
	if (value?.kind !== "string") return null
	const bytes = value.bytes
	if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
		let out = ""
		for (let i = 2; i + 1 < bytes.length; i += 2) {
			out += String.fromCharCode((bytes[i]! << 8) | bytes[i + 1]!)
		}
		return out
	}
	if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
		return new TextDecoder("utf-8").decode(bytes.subarray(3))
	}
	return pdfLatin1(bytes)
}
