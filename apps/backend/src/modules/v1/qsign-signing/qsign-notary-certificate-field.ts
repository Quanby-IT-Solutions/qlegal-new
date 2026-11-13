import {
	A4_PAGE_HEIGHT,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
	certificateLayoutVersionForClause,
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

/** Versions a stored notary field can pin, oldest first. */
const PINNABLE_VERSIONS = [
	9,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
]

/**
 * Layout version whose signature slot is the stored notary field.
 *
 * This is what pins a document to its layout. The locked notary field is
 * created once, on the slot of the layout the document was composed with, and
 * it is the only record the quicksign path keeps of that choice before the act:
 *
 * - v9 keeps the slot from before the Rule I card was dropped 12 pt;
 * - v10 is the Rule I page (200x60 slot);
 * - v11 is the owner's reference layout for every act (90x43.36 slot).
 *
 * The slots differ in size and position for every signer count, so a stored
 * field matches exactly one version. A document whose field sits on v10 stays
 * v10 after v11 ships; its overlay whites out v10's rects on already-hashed
 * bytes, so it must never be re-laid out. A document with no field yet is new
 * and takes the current version for its act, v11 for every act. A field that
 * matches nothing falls back the same way.
 *
 * Collision analysis (every act x signer count 1..6 x versions 9, 10, 11): the
 * slots differ in width/height by far more than {@link FIELD_MATCH_PT} (v9 and
 * v10 are 200x60, v11 is 90x43.36; v9 and v10 differ in y by 12 pt), so a
 * stored field matches exactly one version. The spec asserts it exhaustively.
 */
export function certificateLayoutVersionForNotaryField(
	field: { x: number; y: number; width: number; height: number } | null | undefined,
	signerCount: number,
	clause: Parameters<typeof certificateLayout>[2]
): number {
	const current = certificateLayoutVersionForClause(clause)
	if (!field) return current
	const count = Math.max(signerCount, 1)
	for (const version of PINNABLE_VERSIONS) {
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
