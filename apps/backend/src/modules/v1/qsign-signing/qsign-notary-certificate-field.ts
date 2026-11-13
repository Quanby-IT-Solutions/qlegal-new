import {
	A4_PAGE_HEIGHT,
	type CertificateLayout,
} from "@repo/notarial-pdf"

/** Mirrors platform `NOTARY_CERTIFICATE_PURPOSE`. */
export const NOTARY_CERTIFICATE_PURPOSE = "notary_certificate_signature" as const

/** Label shown on the locked slot in the placement editor. */
export const NOTARY_CERTIFICATE_FIELD_LABEL = "Notary signature — certificate"

/**
 * Field-table geometry for the certificate ink slot (TOP-LEFT origin).
 *
 * Certificate layout rects are PDF bottom-left; signing fields / the editor use
 * top-left. Convert once here so the locked field overlays `rects.signature`.
 */
export function notaryCertificateFieldGeometry(layout: CertificateLayout): {
	x: number
	y: number
	width: number
	height: number
} {
	const rect = layout.rects.signature
	return {
		x: rect.x,
		y: A4_PAGE_HEIGHT - rect.y - rect.height,
		width: rect.width,
		height: rect.height,
	}
}

/** 1-based page index of the first certificate page after the source pages. */
export function certificateFirstPageNumber(
	contentPageCount: number,
	_certificatePageCount: number
): number {
	return contentPageCount + 1
}
