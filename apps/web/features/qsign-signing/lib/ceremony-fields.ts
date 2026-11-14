import type { SigningField } from "@repo/contracts"
import { numberRepeatedLabels, signerFieldLabel, type SigningUiField } from "@repo/signing-ui"

const API_FIELD_TYPES = {
	signature: "SIGNATURE",
	initials: "INITIAL",
	date: "DATE",
	text: "TEXT",
} as const

export type CeremonyRole = "principal" | "witness" | "enp"

export function fieldsForCeremony(
	fields: readonly SigningField[],
	owner: { fieldOwnerId: string; role: CeremonyRole }
): SigningField[] {
	const apiRole = owner.role === "enp" ? "notary" : owner.role
	return fields.filter(field => {
		if (field.role !== apiRole) return false
		const ownerId = field.quicksignSignerId ?? field.signerUserId
		return ownerId === owner.fieldOwnerId
	})
}

/**
 * Other signers' already-signed fields, for the read-only overlay. The server
 * only sends other signers' rows to the ENP, so earlier turns see their own
 * fields and the ENP sees everyone's ink.
 */
export function peerSignedFieldsForCeremony(
	fields: readonly SigningField[],
	owner: { fieldOwnerId: string; role: CeremonyRole }
): SigningField[] {
	const own = new Set(fieldsForCeremony(fields, owner).map(field => field.id))
	return fields.filter(field => !own.has(field.id) && field.signed)
}

/**
 * Whether the signer may turn this field during the ceremony (AD4).
 *
 * Only marks the merge paints — signatures and initials — and never the
 * notary's locked certificate slot, which the certificate renderer draws
 * upright whatever the row says.
 */
export function canRotateCeremonyField(field: Pick<SigningUiField, "type" | "purpose">): boolean {
	if (field.purpose === "notary_certificate_signature") return false
	return field.type === "SIGNATURE" || field.type === "INITIAL"
}

/**
 * One API row as the ceremony draws it.
 *
 * `signerName` is whose field it is. With it the label reads
 * "Jane Doe — Signature" (or "Notary Jane Doe — Certificate" on the locked
 * certificate slot); without it the stored label is kept.
 */
export function toCeremonyField(field: SigningField, signerName?: string | null): SigningUiField {
	const type = API_FIELD_TYPES[field.type]
	return {
		id: field.id,
		type,
		label: signerFieldLabel({
			type,
			signerName,
			purpose: field.purpose ?? null,
			fallbackLabel: field.label,
		}),
		pageNumber: field.page,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		signed: field.signed,
		signatureValue: field.signatureValue ?? undefined,
		rotation: field.rotation,
		recipientId: field.quicksignSignerId ?? field.signerUserId ?? `role:${field.role}`,
		required: true,
		options: [],
		purpose:
			field.purpose === "notary_certificate_signature" ? "notary_certificate_signature" : null,
	}
}

/**
 * Every row as the ceremony draws it, labelled with the signer's name.
 *
 * Repeats are numbered ("Jane Doe — Signature 1", "Jane Doe — Signature 2")
 * so each row in "Your fields" and each "Sign …" button names one field.
 * Leave `signerName` out for rows whose owner is not known here (other
 * signers' ink): they keep their stored labels.
 */
export function toCeremonyFields(
	fields: readonly SigningField[],
	signerName?: string | null
): SigningUiField[] {
	const ui = fields.map(field => toCeremonyField(field, signerName))
	const labels = numberRepeatedLabels(ui.map(field => field.label))
	return ui.map((field, index) => ({ ...field, label: labels[index] ?? field.label }))
}

/** Field types where a signer's first mark fills the rest of that type. */
const AUTO_FILL_TYPES = new Set<string>(["SIGNATURE", "INITIAL"])

/**
 * How many other fields the signer's mark on `targetId` also fills. Mirrors the
 * backend rule: the first signature fills the signer's other unsigned
 * signature fields, the first initials fill their other initials, and the two
 * never mix. Once they have a mark of that type the answer is 0 (a per-field
 * redo). The notary certificate field counts only for the ENP.
 * `fields` is the signer's own list from {@link fieldsForCeremony}.
 */
export function autoFillCount(
	fields: readonly SigningUiField[],
	targetId: string,
	role: CeremonyRole
): number {
	const target = fields.find(field => field.id === targetId)
	if (!target || !AUTO_FILL_TYPES.has(target.type)) return 0
	const sameType = fields.filter(
		field =>
			field.type === target.type &&
			(field.purpose !== "notary_certificate_signature" || role === "enp")
	)
	if (sameType.some(field => field.id !== target.id && field.signed)) return 0
	return sameType.filter(field => field.id !== target.id && !field.signed).length
}
