import { normalizeNotarialAttestationText } from "@repo/contracts"

export type AttestationPlaceholderValues = {
	notarizationDate: string
	principalName: string
	enpName: string
	idUsedForVerification: string
	enpSigningDate: string
}

export function resolveAttestationPlaceholders(
	content: string,
	values: AttestationPlaceholderValues
): string {
	const resolved = content
		.replaceAll("{{NOTARIZATION_DATE}}", values.notarizationDate)
		.replaceAll("{{PRINCIPAL_NAME}}", values.principalName)
		.replaceAll("{{ENP_NAME}}", values.enpName)
		.replaceAll("{{ID_USED_FOR_VERIFICATION}}", values.idUsedForVerification)
		.replaceAll("{{ENP_SIGNING_DATE}}", values.enpSigningDate)
		.replace(/\{\{[A-Z0-9_]+\}\}/g, "____________________________")

	return normalizeNotarialAttestationText(resolved)
}

/**
 * Several principals for one {{PRINCIPAL_NAME}}: "A", "A and B", "A, B and C".
 * Blank and repeated names are dropped.
 */
export function joinPrincipalNames(names: readonly string[]): string {
	const unique = [...new Set(names.map(name => name.trim()).filter(Boolean))]
	if (unique.length <= 1) return unique[0] ?? ""
	return `${unique.slice(0, -1).join(", ")} and ${unique.at(-1)}`
}

export function formatAttestationDate(value: Date): string {
	return new Intl.DateTimeFormat("en-PH", {
		year: "numeric",
		month: "long",
		day: "numeric",
	}).format(value)
}
