import {
	concatTransformationMatrix,
	degrees,
	PDFDocument,
	popGraphicsState,
	pushGraphicsState,
	rgb,
	StandardFonts,
	type PDFFont,
	type PDFPage,
} from "pdf-lib"

import { CERTIFICATE_REFERENCE_LAYOUT_VERSION } from "./certificate-layout.js"
import { notarialFrameScale } from "./frame-geometry.js"
import { pageFrameView, type PageFrameView } from "./frame-placement.js"

/**
 * T-015 host patches for Super Admin corrected copies (recorded in QSIGN-SYNC.md):
 * free-text overlays, the one-line revision notice on the certificate, and the draft
 * watermark used only by the editor's backdrop and preview (never stored, never signed).
 *
 * Overlay boxes are measured in displayed page space (CropBox + /Rotate applied) with a
 * top-left origin, in PDF points, the same space the editor draws in.
 */

export type TextOverlayBox = {
	id: string
	/** 1-based page. */
	page: number
	x: number
	y: number
	width: number
	height: number
	text: string
	fontSize: number
}

export const TEXT_OVERLAY_LINE_HEIGHT = 1.2
const TEXT_OVERLAY_PADDING = 2
const OVERLAY_INK = rgb(0, 0, 0)
const NOTICE_INK = rgb(0.2, 0.2, 0.2)
const WATERMARK_INK = rgb(0.8, 0.1, 0.1)
export const DRAFT_WATERMARK_TEXT = "DRAFT REVISION – NOT VALID"

/** Characters Helvetica (WinAnsi) cannot print, de-duplicated, in order of first use. */
export function unsupportedWinAnsiCharacters(text: string, font: PDFFont): string[] {
	const bad: string[] = []
	for (const char of Array.from(text)) {
		if (char === "\n" || char === "\r" || char === "\t") continue
		try {
			font.encodeText(char)
		} catch {
			if (!bad.includes(char)) bad.push(char)
		}
	}
	return bad
}

/** Helvetica for measuring and encoding checks, outside any document being built. */
export async function standaloneHelvetica(): Promise<PDFFont> {
	const pdf = await PDFDocument.create()
	return pdf.embedFont(StandardFonts.Helvetica)
}

/**
 * Word-wrap the overlay text inside its box. `overflows` is true when the wrapped lines do not
 * fit the box height, or a single word is wider than the box. Overflow is a save-time warning
 * and a publish-time refusal; it is never silently clipped.
 */
export function layoutTextOverlay(
	overlay: Pick<TextOverlayBox, "width" | "height" | "text" | "fontSize">,
	font: PDFFont
): { lines: string[]; overflows: boolean } {
	const size = overlay.fontSize
	const maxWidth = Math.max(0, overlay.width - TEXT_OVERLAY_PADDING * 2)
	const lines: string[] = []
	let overflows = false
	for (const paragraph of overlay.text.replace(/\r\n?/g, "\n").split("\n")) {
		const words = paragraph.split(/\s+/).filter(Boolean)
		if (words.length === 0) {
			lines.push("")
			continue
		}
		let line = ""
		for (const word of words) {
			if (font.widthOfTextAtSize(word, size) > maxWidth) overflows = true
			const candidate = line ? `${line} ${word}` : word
			if (!line || font.widthOfTextAtSize(candidate, size) <= maxWidth) {
				line = candidate
			} else {
				lines.push(line)
				line = word
			}
		}
		lines.push(line)
	}
	const needed = lines.length * size * TEXT_OVERLAY_LINE_HEIGHT + TEXT_OVERLAY_PADDING * 2
	if (needed > overlay.height + 0.5) overflows = true
	return { lines, overflows }
}

function inDisplayedSpace(page: PDFPage, view: PageFrameView, paint: () => void) {
	if (view.identity) {
		paint()
		return
	}
	const [a, b, c, d, e, f] = view.matrix
	page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a, b, c, d, e, f))
	paint()
	page.pushOperators(popGraphicsState())
}

/**
 * Draw each overlay on its page (Helvetica, WinAnsi). The caller validates first: a character
 * Helvetica cannot encode throws here rather than being dropped.
 */
export async function drawTextOverlays(
	pdf: PDFDocument,
	overlays: readonly TextOverlayBox[]
): Promise<{ overflowIds: string[] }> {
	if (overlays.length === 0) return { overflowIds: [] }
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const pages = pdf.getPages()
	const overflowIds: string[] = []
	for (const overlay of overlays) {
		const page = pages[overlay.page - 1]
		if (!page)
			throw new Error(
				`Text overlay ${overlay.id} is on page ${overlay.page}, which does not exist.`
			)
		const view = pageFrameView(page)
		const { lines, overflows } = layoutTextOverlay(overlay, font)
		if (overflows) overflowIds.push(overlay.id)
		inDisplayedSpace(page, view, () => {
			const lineHeight = overlay.fontSize * TEXT_OVERLAY_LINE_HEIGHT
			const top = view.visualHeight - overlay.y - TEXT_OVERLAY_PADDING
			lines.forEach((line, index) => {
				if (!line) return
				page.drawText(line, {
					x: overlay.x + TEXT_OVERLAY_PADDING,
					y: top - overlay.fontSize - index * lineHeight,
					size: overlay.fontSize,
					font,
					color: OVERLAY_INK,
				})
			})
		})
	}
	return { overflowIds }
}

/**
 * One 6pt line on the first certificate page saying this is a corrected copy, e.g.
 * "Corrected copy · Revision 2 · issued 27 Nov 2026 · supersedes QS-ABCDE-FGHIJ". On a v11
 * certificate it sits just above the footer rule; on v10 and older at the bottom margin.
 */
export async function drawRevisionNotice(
	pdf: PDFDocument,
	input: { notice: string; certificatePages: number; layoutVersion: number | null }
): Promise<void> {
	const notice = input.notice.trim()
	if (!notice) return
	const pages = pdf.getPages()
	const page = pages[pages.length - input.certificatePages]
	if (!page) return
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const view = pageFrameView(page)
	const scale = notarialFrameScale(view.visualWidth, view.visualHeight)
	const size = 6 * scale
	const clean = Array.from(notice)
		.filter(char => unsupportedWinAnsiCharacters(char, font).length === 0)
		.join("")
	const width = font.widthOfTextAtSize(clean, size)
	const y =
		input.layoutVersion === CERTIFICATE_REFERENCE_LAYOUT_VERSION
			? 53 * scale + 3 * scale
			: 12 * scale
	inDisplayedSpace(page, view, () => {
		page.drawText(clean, {
			x: Math.max(4, (view.visualWidth - width) / 2),
			y,
			size,
			font,
			color: NOTICE_INK,
		})
	})
}

/**
 * The editor's draft watermark: a diagonal red line at 30% opacity on every page. Only the
 * backdrop and preview endpoints use it; a watermarked file is never stored or signed.
 */
export async function watermarkDraft(bytes: Uint8Array): Promise<Uint8Array> {
	const pdf = await PDFDocument.load(bytes)
	const font = await pdf.embedFont(StandardFonts.HelveticaBold)
	for (const page of pdf.getPages()) {
		const view = pageFrameView(page)
		const diagonal = Math.hypot(view.visualWidth, view.visualHeight)
		const size = Math.max(12, Math.min(64, (diagonal * 0.7) / 16))
		const width = font.widthOfTextAtSize(DRAFT_WATERMARK_TEXT, size)
		const angle = Math.atan2(view.visualHeight, view.visualWidth)
		const cx = view.visualWidth / 2
		const cy = view.visualHeight / 2
		const x = cx - (Math.cos(angle) * width) / 2 + (Math.sin(angle) * size) / 3
		const y = cy - (Math.sin(angle) * width) / 2 - (Math.cos(angle) * size) / 3
		inDisplayedSpace(page, view, () => {
			page.drawText(DRAFT_WATERMARK_TEXT, {
				x,
				y,
				size,
				font,
				color: WATERMARK_INK,
				opacity: 0.3,
				rotate: degrees((angle * 180) / Math.PI),
			})
		})
	}
	return pdf.save({ useObjectStreams: false })
}
