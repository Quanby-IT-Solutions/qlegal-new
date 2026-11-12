import type { SigningField } from "@repo/contracts"
import type { SigningUiField } from "@repo/signing-ui"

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

export function toCeremonyField(field: SigningField): SigningUiField {
	return {
		id: field.id,
		type: API_FIELD_TYPES[field.type],
		label: field.label ?? "",
		pageNumber: field.page,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		signed: field.signed,
		rotation: field.rotation,
		recipientId: field.quicksignSignerId ?? field.signerUserId ?? `role:${field.role}`,
		required: true,
		options: [],
		purpose: null,
	}
}
