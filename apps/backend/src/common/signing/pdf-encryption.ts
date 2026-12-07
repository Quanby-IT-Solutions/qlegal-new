/**
 * Whether a PDF is password-encrypted. Used before anything goes to the Supreme Court: an encrypted
 * copy must never be sent there.
 *
 * {@link pdfIsEncrypted} reads the parsed trailer chain (`startxref` -> `/Prev` -> `/XRefStm`,
 * classic tables and cross-reference streams alike, shared with uploads via `@repo/contracts`).
 * A document whose text merely contains "/Encrypt" is no longer refused; only when no trailer can be
 * read at all does it fall back to the byte scan, which still errs on the safe side.
 */

import { pdfIsEncrypted as pdfTrailerChainEncrypted } from "@repo/contracts"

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

/**
 * The parsed trailer chain, or either legacy check when the file is unusual enough that pdf-lib
 * style parsing found no trailer (so nothing the old check refused for a real `/Encrypt` entry
 * now passes). Prefer this one.
 */
export function pdfIsEncrypted(bytes: Uint8Array): boolean {
	if (bytes.length === 0) return false
	return pdfTrailerChainEncrypted(bytes) || pdfTrailerEncrypted(bytes)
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
