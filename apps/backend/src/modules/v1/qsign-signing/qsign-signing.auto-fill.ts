import { NOTARY_CERTIFICATE_PURPOSE } from "./qsign-notary-certificate-field"

/** The parts of a signing field row the auto-fill rule reads. */
export type AutoFillRow = {
	id: string
	type: string
	purpose?: string | null
	signedAt: Date | null
	signatureValue: string | null
}

/** Only these field types share one mark across a signer's fields. */
const AUTO_FILL_TYPES = new Set(["signature", "initials"])

/**
 * Which fields one mark lands on when a signer signs `target`.
 *
 * `own` is every field the caller owns on the document (see `signerOwnsField`),
 * so another signer's field is never in it. The first signature a signer gives
 * also fills each of their other unsigned signature fields, and the first
 * initials fill their other unsigned initials fields. The two types never mix.
 * Once the signer has a mark of that type, a later sign (for example a redo of
 * one cleared field) lands on that one field only.
 *
 * The locked notary certificate slot counts only for the ENP: their first
 * signature fills it too. Any other caller never fills it.
 */
export function autoFillFieldIds(input: {
	target: AutoFillRow
	own: readonly AutoFillRow[]
	callerIsNotary: boolean
}): string[] {
	const { target, own, callerIsNotary } = input
	if (!AUTO_FILL_TYPES.has(target.type)) return [target.id]
	const countsForCaller = (row: AutoFillRow) =>
		row.purpose !== NOTARY_CERTIFICATE_PURPOSE || callerIsNotary
	const sameType = own.filter(row => row.type === target.type && countsForCaller(row))
	const alreadyMarked = sameType.some(
		row =>
			row.id !== target.id &&
			((row.signedAt !== null && row.signedAt !== undefined) ||
				(row.signatureValue !== null && row.signatureValue !== undefined))
	)
	if (alreadyMarked) return [target.id]
	const rest = sameType.filter(
		row =>
			row.id !== target.id &&
			(row.signedAt === null || row.signedAt === undefined) &&
			(row.signatureValue === null || row.signatureValue === undefined)
	)
	return [target.id, ...rest.map(row => row.id)]
}
