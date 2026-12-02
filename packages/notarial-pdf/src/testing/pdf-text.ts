import { inflateSync } from "node:zlib"

/**
 * Pulls the drawn strings back out of a rendered PDF.
 *
 * pdf-lib Flate-compresses page content streams, so asserting on the raw bytes
 * silently passes for text that was never drawn. Inflating each stream and
 * decoding the text-showing operators gives an assertion that actually fails
 * when a section stops being rendered.
 *
 * pdf-lib writes the operand as a hex string (`<4869> Tj`) rather than a
 * literal, so hex is the case that matters here; literals are handled too in
 * case that ever changes.
 *
 * Test-only: this is a deliberately shallow content-stream reader, not a
 * general PDF text extractor. It ignores positioning, so the output is a bag
 * of drawn strings rather than reading order.
 */
export function extractPdfText(pdf: Buffer): string {
	const raw = pdf.toString("latin1")
	const chunks: string[] = []

	const streamPattern = /stream\r?\n([\s\S]*?)endstream/g
	let stream: RegExpExecArray | null

	while ((stream = streamPattern.exec(raw)) !== null) {
		const body = Buffer.from(stream[1]!, "latin1")

		let decoded: string
		try {
			decoded = inflateSync(body).toString("latin1")
		} catch {
			// Not a Flate stream — read it as-is.
			decoded = body.toString("latin1")
		}

		for (const show of decoded.matchAll(/<([0-9a-fA-F\s]+)>\s*Tj/g)) {
			chunks.push(Buffer.from(show[1]!.replace(/\s+/g, ""), "hex").toString("latin1"))
		}

		for (const show of decoded.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) {
			chunks.push(show[1]!.replace(/\\([()\\])/g, "$1"))
		}
	}

	return chunks.join("\n")
}
