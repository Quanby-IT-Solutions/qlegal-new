import { Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, type SQL } from "drizzle-orm"

import { signingDocumentFields } from "@repo/db/schema"
import {
	A4_PAGE_HEIGHT,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
	certificateLayoutVersionForClause,
	type CertificateLayout,
} from "@repo/notarial-pdf"

import type { SigningTx } from "./qsign-signing.lock"

/** Anything with a drizzle `select`: the shared pool or a transaction. */
type FieldExecutor = { select: SigningTx["select"] }

/** Mirrors platform `NOTARY_CERTIFICATE_PURPOSE`. */
export const NOTARY_CERTIFICATE_PURPOSE = "notary_certificate_signature" as const

/** Label on the locked slot when the notary's name is not known. */
export const NOTARY_CERTIFICATE_FIELD_LABEL = "Notary signature — certificate"

/**
 * Stored label for the locked slot: "Notary Jane Doe — Certificate".
 *
 * Mirrors `signerFieldLabel` in `@repo/signing-ui`, which works the same label
 * out again when the field is shown — so a later change of notary still reads
 * right in the editor and the ceremony. This copy keeps the stored row
 * meaningful for anything that reads it directly.
 */
export function notaryCertificateFieldLabel(notaryName?: string | null): string {
	const name = notaryName?.trim()
	return name ? `Notary ${name} — Certificate` : NOTARY_CERTIFICATE_FIELD_LABEL
}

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

/**
 * A stored field matches a layout slot when every edge is within this many
 * points. The comparison is inclusive: a field exactly 0.6 pt off still
 * matches, and {@link FIELD_EPSILON} absorbs the float noise a 0.6 difference
 * of two doubles carries (a stored 100.6 against a computed 100.0 is 0.6000000000000085).
 */
const FIELD_MATCH_PT = 0.6
const FIELD_EPSILON = 1e-6

/**
 * Looser bound for the nearest-version fallback, in points on the worst edge.
 *
 * The editor stores the slot it was given, and an old build or a hand-edited
 * row can sit a little off it. Up to this far, the nearest layout is the one
 * the field was placed on: the slots of different versions are at least 12 pt
 * apart (v9 and v10 differ in y by 12 pt; v10 and v11 in width by 110 pt), so
 * no field within this bound of one version is anywhere near another.
 * Beyond it nothing is a safe guess and the document fails closed.
 */
export const FIELD_NEAREST_BOUND_PT = 3

const pinLog = new Logger("QsignNotaryCertificateField")

type FieldBox = { x: number; y: number; width: number; height: number }

/** Versions a stored notary field can pin, oldest first. */
const PINNABLE_VERSIONS = [
	9,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
]

/** The worst edge difference between a stored field and a layout's slot. */
function fieldDistance(a: FieldBox, b: FieldBox): number {
	return Math.max(
		Math.abs(a.x - b.x),
		Math.abs(a.y - b.y),
		Math.abs(a.width - b.width),
		Math.abs(a.height - b.height)
	)
}

/**
 * The one locked notary field of a document, from every row stored for it.
 *
 * Placement creates exactly one `notary_certificate_signature` row per
 * document, but nothing in the table forbids a second, and a reader that took
 * "the first row" would pin the layout on whichever the database returned.
 * Readers order by `created_at, id` (deterministic) and pass every row here:
 *
 * - no rows: `null`, a new document;
 * - rows that agree on all four edges (within {@link FIELD_MATCH_PT}): the
 *   first, since they describe one slot;
 * - rows that conflict: fail closed. Two different slots mean two different
 *   layouts, the sealed page would use one and the editor box the other, and
 *   the notary's ink would land in the wrong place on a legal certificate.
 */
export function resolveNotaryCertificateField(rows: readonly FieldBox[]): FieldBox | null {
	const [first, ...rest] = rows
	if (!first) return null
	const conflicting = rest.find(row => fieldDistance(first, row) > FIELD_MATCH_PT + FIELD_EPSILON)
	if (conflicting) {
		pinLog.error(
			`Refusing to pin the certificate layout: ${rows.length} notary certificate fields disagree ` +
				`(${describeBox(first)} vs ${describeBox(conflicting)}).`
		)
		throw new ORPCError("CONFLICT", {
			message:
				"This document has more than one notary certificate signature field and they do not agree, so its certificate layout cannot be chosen safely. Ask support to remove the extra field.",
		})
	}
	return first
}

/**
 * Read the locked notary field for a scope. Both layout-pin readers (the
 * backdrop in the signing service, the seal in the notarize package) call this,
 * so the ORDER BY and the multi-row rule live in one place (QUA-563).
 */
export async function readNotaryCertificateField(
	executor: FieldExecutor,
	scopeWhere: SQL
): Promise<FieldBox | null> {
	const rows = await executor
		.select({
			x: signingDocumentFields.x,
			y: signingDocumentFields.y,
			width: signingDocumentFields.width,
			height: signingDocumentFields.height,
		})
		.from(signingDocumentFields)
		.where(and(scopeWhere, eq(signingDocumentFields.purpose, NOTARY_CERTIFICATE_PURPOSE)))
		.orderBy(asc(signingDocumentFields.createdAt), asc(signingDocumentFields.id))
	return resolveNotaryCertificateField(rows)
}

function describeBox(box: FieldBox): string {
	const f = (n: number) => Number(n.toFixed(2))
	return `x ${f(box.x)}, y ${f(box.y)}, ${f(box.width)}x${f(box.height)}`
}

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
 * bytes, so it must never be re-laid out.
 *
 * - No stored field: the document is new and takes the current version for its
 *   act, v11 for every act. This is the ONLY case that defaults.
 * - A field within {@link FIELD_MATCH_PT} (inclusive) of a slot: that version.
 * - A field off every slot by more than that but within
 *   {@link FIELD_NEAREST_BOUND_PT} of exactly one: the nearest version, logged.
 * - Anything else fails closed with a CONFLICT error and a log line. A stored
 *   field is a record of the layout the document was placed on, and guessing
 *   the newest for one we cannot read would re-lay-out an in-flight document.
 *
 * Collision analysis (every act x signer count 1..6 x versions 9, 10, 11): the
 * slots differ in width/height by far more than the bounds (v9 and v10 are
 * 200x60, v11 is 90x43.36; v9 and v10 differ in y by 12 pt), so a stored field
 * matches exactly one version. The spec asserts it exhaustively.
 */
export function certificateLayoutVersionForNotaryField(
	field: FieldBox | null | undefined,
	signerCount: number,
	clause: Parameters<typeof certificateLayout>[2]
): number {
	if (!field) return certificateLayoutVersionForClause(clause)
	const count = Math.max(signerCount, 1)
	const scored = PINNABLE_VERSIONS.map(version => ({
		version,
		distance: fieldDistance(
			field,
			notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
		),
	})).sort((a, b) => a.distance - b.distance)
	const [best, runnerUp] = scored
	if (best && best.distance <= FIELD_MATCH_PT + FIELD_EPSILON) return best.version
	if (
		best &&
		best.distance <= FIELD_NEAREST_BOUND_PT + FIELD_EPSILON &&
		(!runnerUp || runnerUp.distance > FIELD_NEAREST_BOUND_PT + FIELD_EPSILON)
	) {
		pinLog.warn(
			`Notary certificate field (${describeBox(field)}) is ${best.distance.toFixed(2)} pt off ` +
				`layout v${best.version}; pinning to it (${count} signer(s), ${String(clause)}).`
		)
		return best.version
	}
	pinLog.error(
		`Notary certificate field (${describeBox(field)}) matches no layout within ` +
			`${FIELD_NEAREST_BOUND_PT} pt (${count} signer(s), ${String(clause)}); refusing to default.`
	)
	throw new ORPCError("CONFLICT", {
		message:
			"The notary signature field on this document does not match any certificate layout, so the certificate cannot be composed safely. Ask support to review the document.",
	})
}

/** 1-based page index of the first certificate page after the source pages. */
export function certificateFirstPageNumber(
	contentPageCount: number,
	_certificatePageCount: number
): number {
	return contentPageCount + 1
}
