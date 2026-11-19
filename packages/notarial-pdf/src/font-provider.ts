import type { PDFDocument, PDFFont, StandardFonts } from "pdf-lib"

/**
 * Embedded replacements for the standard 14 fonts, supplied by the host (QLegal PDF/A trial).
 *
 * Every renderer here asks for a standard face. With no provider registered it gets exactly what
 * it always got, `pdf.embedFont(face)`, so the output is byte-identical. A host that must embed
 * every font (PDF/A) registers a provider that returns an embedded face for the document, or
 * null to keep the standard one for that face.
 *
 * The package stays pdf-lib and qrcode only (see `boundary.spec.ts`): the host owns fontkit and
 * the font files, and nothing here reads the filesystem.
 */
export type NotarialFontProvider = (pdf: PDFDocument, face: StandardFonts) => Promise<PDFFont | null>

let provider: NotarialFontProvider | null = null

/** Register (or clear, with null) the host's font provider. Process-wide. */
export function setNotarialFontProvider(next: NotarialFontProvider | null): void {
	provider = next
}

/** True while a host provider is registered. */
export function notarialFontProviderActive(): boolean {
	return provider !== null
}

/** The host's face for `face`, or null when no provider is set or it declines the face. */
export async function providedNotarialFont(
	pdf: PDFDocument,
	face: StandardFonts
): Promise<PDFFont | null> {
	return provider ? provider(pdf, face) : null
}

/** The host's face when it supplies one, otherwise the standard font, as before. */
export async function embedNotarialFont(pdf: PDFDocument, face: StandardFonts): Promise<PDFFont> {
	return (await providedNotarialFont(pdf, face)) ?? pdf.embedFont(face)
}
