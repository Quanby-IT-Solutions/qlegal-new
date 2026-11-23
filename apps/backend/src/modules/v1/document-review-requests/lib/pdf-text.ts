import type { PDFFont } from "pdf-lib"

/**
 * Text helpers for the CTC letters drawn with pdf-lib standard fonts. No database or Nest
 * imports, so the email templates can use the letter renderer too.
 */

export function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const lines: string[] = []
	for (const paragraph of text.split(/\r?\n/)) {
		let line = ""
		for (const word of paragraph.split(/\s+/).filter(Boolean)) {
			const next = line ? `${line} ${word}` : word
			if (font.widthOfTextAtSize(next, size) <= maxWidth) {
				line = next
			} else {
				if (line) lines.push(line)
				line = word
			}
		}
		lines.push(line)
	}
	return lines
}

/** pdf-lib standard fonts are WinAnsi only; replace what they cannot draw. */
export function winAnsi(text: string): string {
	return text
		.replace(/[‘’]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[–—]/g, "-")
		.replace(/₱/g, "PHP ")
		.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?")
}
