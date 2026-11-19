import * as fontkitModule from "@pdf-lib/fontkit"
import { StandardFonts, type PDFDocument, type PDFFont } from "pdf-lib"

import { notarialFontProviderActive, setNotarialFontProvider } from "@repo/notarial-pdf"

import { readPdfaAsset } from "./pdfa-assets"

/**
 * Embedded faces for the notarial renderers (from the PDF/A trial).
 *
 * NOT registered by the seal. The provider is process-wide: once registered, every later compose
 * (user copies included) would embed Liberation instead of the standard 14. The Supreme Court copy
 * gets its embedded fonts from Ghostscript instead. Kept for a future per-call font provider.
 *
 * PDF/A requires every font to be embedded; the standard 14 that `@repo/notarial-pdf` draws with
 * are not. Each standard face the renderers use maps to its Liberation equivalent, which shares
 * its advance widths, so text measured with the standard metrics (the Rule I seal check, the v11
 * certificate layout) still fits. A face with no mapping falls back to the standard font.
 */
const LIBERATION: Partial<Record<StandardFonts, string>> = {
	[StandardFonts.Helvetica]: "fonts/LiberationSans-Regular.ttf",
	[StandardFonts.HelveticaBold]: "fonts/LiberationSans-Bold.ttf",
	[StandardFonts.HelveticaOblique]: "fonts/LiberationSans-Italic.ttf",
	[StandardFonts.TimesRoman]: "fonts/LiberationSerif-Regular.ttf",
	[StandardFonts.TimesRomanBold]: "fonts/LiberationSerif-Bold.ttf",
}

type Fontkit = Parameters<PDFDocument["registerFontkit"]>[0]

/** `@pdf-lib/fontkit` is a UMD bundle; the interop wrapper depends on who loads it. */
function resolveFontkit(): Fontkit {
	const candidates = [
		(fontkitModule as unknown as { default?: unknown }).default,
		fontkitModule as unknown,
	]
	for (const candidate of candidates) {
		if (candidate && typeof (candidate as { create?: unknown }).create === "function") {
			return candidate as Fontkit
		}
	}
	throw new Error("@pdf-lib/fontkit did not expose create()")
}

/** One embedding per face per document, however many renderers ask for it. */
const embedded = new WeakMap<PDFDocument, Map<StandardFonts, Promise<PDFFont>>>()

export async function embedPdfaFont(
	pdf: PDFDocument,
	face: StandardFonts
): Promise<PDFFont | null> {
	const file = LIBERATION[face]
	if (!file) return null
	let faces = embedded.get(pdf)
	if (!faces) {
		faces = new Map()
		embedded.set(pdf, faces)
		pdf.registerFontkit(resolveFontkit())
	}
	let font = faces.get(face)
	if (!font) {
		font = pdf.embedFont(readPdfaAsset(file), { subset: true })
		faces.set(face, font)
	}
	return font
}

/**
 * Registers the embedded faces with `@repo/notarial-pdf`. Idempotent. Process-wide: once the flag
 * has registered it, every notarial render in this process embeds its fonts.
 */
export function registerPdfaFontProvider(): void {
	if (notarialFontProviderActive()) return
	setNotarialFontProvider(embedPdfaFont)
}
