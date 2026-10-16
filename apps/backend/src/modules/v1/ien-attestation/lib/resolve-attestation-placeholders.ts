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

export function formatAttestationDate(value: Date): string {
	return new Intl.DateTimeFormat("en-PH", {
		year: "numeric",
		month: "long",
		day: "numeric",
	}).format(value)
}
