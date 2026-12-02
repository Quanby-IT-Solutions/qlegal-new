/**
 * Whether a PDF is password-encrypted. Two checks, either one is enough to say yes:
 *
 * - the bytes mention `/Encrypt` anywhere (cheap; may over-report on a document that merely
 *   contains that text, which errs on the safe side);
 * - a trailer (or cross-reference stream dictionary) reached from the last `startxref`, following
 *   `/Prev`, carries an `/Encrypt` entry.
 *
 * Used before anything goes to the Supreme Court: an encrypted copy must never be sent there.
 */

const ENCRYPT = Buffer.from("/Encrypt")
const STARTXREF = Buffer.from("startxref")
const MAX_TRAILERS = 64
const DICT_WINDOW = 4096

export function pdfBytesMentionEncrypt(bytes: Uint8Array): boolean {
	return (
		bytes.length > 0 &&
		Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(ENCRYPT)
	)
}

/** True when a trailer on the `startxref` / `/Prev` chain names an `/Encrypt` dictionary. */
export function pdfTrailerEncrypted(bytes: Uint8Array): boolean {
	const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const last = buf.lastIndexOf(STARTXREF)
	if (last < 0) return false
	const match = /startxref\s+(\d+)/.exec(buf.subarray(last, last + 64).toString("latin1"))
	let offset = match ? Number(match[1]) : Number.NaN
	const seen = new Set<number>()
	for (let i = 0; i < MAX_TRAILERS && Number.isSafeInteger(offset) && offset >= 0; i++) {
		if (offset >= buf.length || seen.has(offset)) break
		seen.add(offset)
		const dict = trailerDictionaryAt(buf, offset)
		if (!dict) break
		if (/\/Encrypt[\s/<\d]/.test(dict)) return true
		const prev = /\/Prev\s+(\d+)/.exec(dict)
		offset = prev ? Number(prev[1]) : Number.NaN
	}
	return false
}

/** Both checks. Prefer this one. */
export function pdfIsEncrypted(bytes: Uint8Array): boolean {
	return pdfBytesMentionEncrypt(bytes) || pdfTrailerEncrypted(bytes)
}

/**
 * The trailer dictionary text for the cross-reference section at `offset`: the `trailer << >>`
 * after a classic table, or the dictionary of a cross-reference stream object.
 */
function trailerDictionaryAt(buf: Buffer, offset: number): string | null {
	const head = buf.subarray(offset, offset + 16).toString("latin1")
	if (head.startsWith("xref")) {
		const at = buf.indexOf("trailer", offset, "latin1")
		if (at < 0) return null
		return (
			buf
				.subarray(at, at + DICT_WINDOW)
				.toString("latin1")
				.split("startxref")[0] ?? null
		)
	}
	const window = buf.subarray(offset, offset + DICT_WINDOW).toString("latin1")
	if (!/^\s*\d+\s+\d+\s+obj/.test(window)) return null
	const end = window.indexOf("stream")
	return end > 0 ? window.slice(0, end) : window
}
