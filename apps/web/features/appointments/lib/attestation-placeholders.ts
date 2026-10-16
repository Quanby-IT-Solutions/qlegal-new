export type AttestationPlaceholderKind = "prefilled" | "custom"

export type AttestationPlaceholder = {
	key: string
	label: string
	description: string
	token: string
	kind: AttestationPlaceholderKind
}

export const PREFILLED_ATTESTATION_PLACEHOLDERS: AttestationPlaceholder[] = [
	{
		key: "notarization_date",
		label: "Date of notarization",
		description: "Date the notarial act is completed.",
		token: "{{NOTARIZATION_DATE}}",
		kind: "prefilled",
	},
	{
		key: "principal_name",
		label: "Name of principal",
		description: "The principal's verified legal name.",
		token: "{{PRINCIPAL_NAME}}",
		kind: "prefilled",
	},
	{
		key: "enp_name",
		label: "Name of ENP",
		description: "The assigned Electronic Notary Public's verified name.",
		token: "{{ENP_NAME}}",
		kind: "prefilled",
	},
	{
		key: "id_used_for_verification",
		label: "ID used for verification",
		description: "The competent evidence of identity captured during eKYC.",
		token: "{{ID_USED_FOR_VERIFICATION}}",
		kind: "prefilled",
	},
	{
		key: "enp_signing_date",
		label: "ENP signing date",
		description: "Date the ENP signs and seals the act.",
		token: "{{ENP_SIGNING_DATE}}",
		kind: "prefilled",
	},
]

export const DEFAULT_CUSTOM_ATTESTATION_PLACEHOLDERS: AttestationPlaceholder[] = [
	{
		key: "capacity",
		label: "Capacity",
		description: "Representative capacity of the principal.",
		token: "{{CAPACITY}}",
		kind: "custom",
	},
	{
		key: "person_or_entity_represented",
		label: "Person or entity represented",
		description: "Person or entity represented by the principal.",
		token: "{{PERSON_OR_ENTITY_REPRESENTED}}",
		kind: "custom",
	},
]

export function customPlaceholderFromName(name: string): AttestationPlaceholder | null {
	const normalized = name.trim().replace(/\s+/g, " ")
	if (!normalized) return null

	const key = normalized
		.toUpperCase()
		.replace(/[^A-Z0-9]+/g, "_")
		.replace(/^_+|_+$/g, "")
	if (!key) return null

	return {
		key: `custom_${key.toLowerCase()}`,
		label: normalized,
		description: "Custom value entered when the attestation is prepared.",
		token: `{{${key}}}`,
		kind: "custom",
	}
}

export function customPlaceholderFromToken(token: string): AttestationPlaceholder | null {
	const match = token.match(/^\{\{([A-Z0-9_]+)\}\}$/)
	if (!match) return null
	const label = (match[1] ?? "")
		.toLowerCase()
		.replace(/_/g, " ")
		.replace(/\b\w/g, character => character.toUpperCase())
	return {
		key: `custom_${label.toLowerCase()}`,
		label,
		description: "Custom value entered when the attestation is prepared.",
		token,
		kind: "custom",
	}
}

export function insertAttestationPlaceholder(
	value: string,
	token: string,
	selectionStart: number | null,
	selectionEnd: number | null
): { value: string; cursor: number } {
	const start = selectionStart ?? value.length
	const end = selectionEnd ?? start
	const nextValue = `${value.slice(0, start)}${token}${value.slice(end)}`
	return { value: nextValue, cursor: start + token.length }
}

export function removeAttestationPlaceholder(value: string, token: string): string {
	return value.replaceAll(token, "")
}

export function tokensInAttestationContent(value: string): string[] {
	return [...new Set(value.match(/\{\{[A-Z0-9_]+\}\}/g) ?? [])]
}
