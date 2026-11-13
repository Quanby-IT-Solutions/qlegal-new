import {
	A4_PAGE_HEIGHT,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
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

const FIELD_MATCH_PT = 0.6

/**
 * Layout version whose signature slot is the stored notary field.
 *
 * v9 keeps the slot from before the Rule I card was dropped 12 pt. A field
 * created on that page still has v9's top-left y. New placements, and a field
 * that matches neither, use the current version.
 */
export function certificateLayoutVersionForNotaryField(
	field: { x: number; y: number; width: number; height: number } | null | undefined,
	signerCount: number,
	clause: Parameters<typeof certificateLayout>[2]
): number {
	const current = CERTIFICATE_RULE_I_LAYOUT_VERSION
	if (!field) return current
	const count = Math.max(signerCount, 1)
	for (const version of [9, current]) {
		const geometry = notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
		if (
			Math.abs(geometry.x - field.x) <= FIELD_MATCH_PT &&
			Math.abs(geometry.y - field.y) <= FIELD_MATCH_PT &&
			Math.abs(geometry.width - field.width) <= FIELD_MATCH_PT &&
			Math.abs(geometry.height - field.height) <= FIELD_MATCH_PT
		) {
			return version
		}
	}
	return current
}

/** 1-based page index of the first certificate page after the source pages. */
export function certificateFirstPageNumber(
	contentPageCount: number,
	_certificatePageCount: number
): number {
	return contentPageCount + 1
}
