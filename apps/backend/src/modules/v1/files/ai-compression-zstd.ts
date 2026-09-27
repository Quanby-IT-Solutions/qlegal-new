/**
 * ZSTD helpers for AI Compression Agent Ver 2.
 * Used for general / other doc-type payloads (e.g. DOCX) where stream compression helps.
 * PDFs/images still use the PDF/image pipeline — ZSTD alone rarely shrinks already-compressed media.
 */

export async function zstdCompress(input: Buffer): Promise<Buffer | null> {
	try {
		const { compress } = await import("@mongodb-js/zstd")
		const out = await compress(input, 3)
		return Buffer.from(out)
	} catch {
		return null
	}
}

export async function zstdDecompress(input: Buffer): Promise<Buffer | null> {
	try {
		const { decompress } = await import("@mongodb-js/zstd")
		const out = await decompress(input)
		return Buffer.from(out)
	} catch {
		return null
	}
}

/** Prefer ZSTD result only when it beats the savings threshold. */
export async function zstdCompressIfWorthwhile(
	input: Buffer,
	minSavingsRatio = 0.05
): Promise<{ bytes: Buffer; applied: boolean }> {
	const compressed = await zstdCompress(input)
	if (!compressed) return { bytes: input, applied: false }
	const savings = (input.byteLength - compressed.byteLength) / input.byteLength
	if (savings < minSavingsRatio) return { bytes: input, applied: false }
	return { bytes: compressed, applied: true }
}
