import type { SigningField } from "@repo/contracts"
import { numberRepeatedLabels, signerFieldLabel, type SigningUiField } from "@repo/signing-ui"

import { signingUiTypeFromApiField } from "./signing-field-ui-type"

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

const PEER_ROLE_NAMES: Record<SigningField["role"], string> = {
	principal: "Principal",
	witness: "Witness",
	notary: "Notary",
}

/**
 * Every other party's field, for the read-only overlay, labelled with whose it is.
 *
 * - Not signed yet: "Maria Santos — Signature" (drawn as a gray placeholder).
 * - Signed, ink not shared yet: "Signed by Maria Santos". The server only sends
 *   another party's ink once that party has completed the document.
 * - Signed with ink: the ink itself.
 * - The notary certificate slot reads "Notary certificate" until it is sealed.
 *
 * `signerNames` maps a signer's user id to the roster display name; unknown
 * owners fall back to their role ("Principal", "Witness", "Notary").
 */
export function peerFieldsForCeremony(
	fields: readonly SigningField[],
	owner: { fieldOwnerId: string; role: CeremonyRole },
	signerNames: Readonly<Record<string, string>> = {}
): SigningUiField[] {
	const own = new Set(fieldsForCeremony(fields, owner).map(field => field.id))
	const peers = fields.filter(field => !own.has(field.id))
	return peers.map(field => {
		const ownerId = field.signerUserId ?? field.quicksignSignerId
		const name = (ownerId ? signerNames[ownerId]?.trim() : "") || PEER_ROLE_NAMES[field.role]
		const certificate = field.purpose === "notary_certificate_signature"
		const base = toCeremonyField(field, certificate ? null : name)
		if (certificate && !field.signed) return { ...base, label: "Notary certificate" }
		if (field.signed && !field.signatureValue) return { ...base, label: `Signed by ${name}` }
		return base
	})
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
 * Whether this ceremony role gets a rotate control at all (BC-14).
 *
 * Only the ENP. A client's plotted signature keeps the orientation the ENP
 * placed it with: no rotate control on the overlay or in the field list, and
 * the server refuses the call for anyone but the notary. Turning the phone
 * only re-lays the page out; it never changes a field's stored rotation.
 */
export function ceremonyRoleMayRotate(role: CeremonyRole): boolean {
	return role === "enp"
}

/**
 * One API row as the ceremony draws it.
 *
 * `signerName` is whose field it is. With it the label reads
 * "Jane Doe — Signature" (or "Notary Jane Doe — Certificate" on the locked
 * certificate slot); without it the stored label is kept.
 */
export function toCeremonyField(field: SigningField, signerName?: string | null): SigningUiField {
	const type = signingUiTypeFromApiField(field)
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

function documentOrder(a: SigningUiField, b: SigningUiField): number {
	return a.pageNumber - b.pageNumber || a.y - b.y || a.x - b.x
}

/**
 * The signer's next unsigned field after `currentId`, in document order (page,
 * then top to bottom, then left to right), wrapping round to the first. Fields
 * the server auto-filled come back signed, so they are skipped like any other
 * signed field. Null once every field is signed.
 */
export function nextUnsignedFieldId(
	fields: readonly SigningUiField[],
	currentId: string | null | undefined
): string | null {
	const ordered = [...fields].sort(documentOrder)
	const start = currentId ? ordered.findIndex(field => field.id === currentId) : -1
	for (let step = 1; step <= ordered.length; step++) {
		const field = ordered[(start + step + ordered.length) % ordered.length]
		if (field && !field.signed) return field.id
	}
	return null
}
