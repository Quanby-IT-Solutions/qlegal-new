import { describe, expect, it } from "vitest"

import {
	dmDownloadFileName,
	dmLabelLooksLikeDocument,
	isDmImageAttachment,
	isDmPreviewableImageMime,
} from "./upload-dm-attachment"

describe("isDmImageAttachment (T-013 §4.1)", () => {
	it("lets the real type win over the name", () => {
		expect(isDmImageAttachment("photo.jpg", "application/pdf")).toBe(false)
		expect(isDmImageAttachment("scan", "image/png")).toBe(true)
		expect(isDmImageAttachment("logo.png", "image/svg+xml")).toBe(false)
	})

	it("falls back to the name when no type is known", () => {
		expect(isDmImageAttachment("photo.JPEG")).toBe(true)
		expect(isDmImageAttachment("notes.pdf")).toBe(false)
		expect(isDmImageAttachment("photo.webp", "")).toBe(true)
	})

	it("only treats browser-displayable raster types as previewable", () => {
		for (const mime of [
			"image/jpeg",
			"image/jpg",
			"image/png",
			"image/gif",
			"image/webp",
			"image/bmp",
		]) {
			expect(isDmPreviewableImageMime(mime)).toBe(true)
		}
		expect(isDmPreviewableImageMime("image/svg+xml")).toBe(false)
		expect(isDmPreviewableImageMime("image/heic")).toBe(false)
		expect(isDmPreviewableImageMime(null)).toBe(false)
	})

	it("spots names that are clearly documents", () => {
		expect(dmLabelLooksLikeDocument("Brief.PDF")).toBe(true)
		expect(dmLabelLooksLikeDocument("contract.docx")).toBe(true)
		expect(dmLabelLooksLikeDocument("photo.jpg")).toBe(false)
	})
})

describe("dmDownloadFileName (T-013 §4.4)", () => {
	it("repairs a legacy photo stored as PDF to .pdf", () => {
		expect(dmDownloadFileName("photo.jpg", "application/pdf")).toBe("photo.pdf")
	})

	it("adds the extension when the label has none", () => {
		expect(dmDownloadFileName("Lease scan", "image/png")).toBe("Lease_scan.png")
		expect(dmDownloadFileName("", "image/jpeg")).toBe("attachment.jpg")
	})

	it("keeps a matching extension, treating .jpeg as .jpg", () => {
		expect(dmDownloadFileName("QLegal-document-2026-09-03.png", "image/png")).toBe(
			"QLegal-document-2026-09-03.png"
		)
		expect(dmDownloadFileName("QLegal-document-2026-09-03-2.jpeg", "image/jpeg")).toBe(
			"QLegal-document-2026-09-03-2.jpeg"
		)
		expect(dmDownloadFileName("x.jpg", "image/jpg")).toBe("x.jpg")
	})

	it("maps every allowed image type and leaves unknown types alone", () => {
		expect(dmDownloadFileName("a.pdf", "image/gif")).toBe("a.gif")
		expect(dmDownloadFileName("a", "image/webp")).toBe("a.webp")
		expect(dmDownloadFileName("a", "image/bmp")).toBe("a.bmp")
		expect(dmDownloadFileName("notes.txt", "application/octet-stream")).toBe("notes.txt")
		expect(dmDownloadFileName("a.png", "image/png; charset=binary")).toBe("a.png")
	})
})
