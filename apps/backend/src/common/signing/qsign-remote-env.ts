/**
 * Completeness rules for DOCUMENT_SIGNING_PROVIDER=qsign-remote.
 * Messages name missing variables only. They never include the variable values.
 */

export type QsignRemoteEnvInput = {
	DOCUMENT_SIGNING_PROVIDER?: string
	QSIGN_API_BASE_URL?: string
	QSIGN_API_CLIENT_CERT_PEM?: string
	QSIGN_API_CLIENT_CERT_PEM_FILE?: string
	QSIGN_API_CLIENT_KEY_PEM?: string
	QSIGN_API_CLIENT_KEY_PEM_FILE?: string
	QSIGN_API_CA_PEM?: string
	QSIGN_API_CA_PEM_FILE?: string
}

const PEM_GROUPS = [
	["QSIGN_API_CLIENT_CERT_PEM", "QSIGN_API_CLIENT_CERT_PEM_FILE"],
	["QSIGN_API_CLIENT_KEY_PEM", "QSIGN_API_CLIENT_KEY_PEM_FILE"],
	["QSIGN_API_CA_PEM", "QSIGN_API_CA_PEM_FILE"],
] as const

function filled(value: string | undefined): boolean {
	return typeof value === "string" && value.trim() !== ""
}

function isHttpsUrl(value: string): boolean {
	try {
		return new URL(value).protocol === "https:"
	} catch {
		return false
	}
}

/** Empty when the provider is not qsign-remote, even if the remote variables are unset or invalid. */
export function qsignRemoteEnvMessages(input: QsignRemoteEnvInput): string[] {
	if (input.DOCUMENT_SIGNING_PROVIDER !== "qsign-remote") return []

	const messages: string[] = []
	const base = input.QSIGN_API_BASE_URL?.trim()
	if (!base) messages.push("QSIGN remote signing is missing QSIGN_API_BASE_URL")
	else if (!isHttpsUrl(base)) messages.push("QSIGN_API_BASE_URL must be an https URL")

	const missingGroups = PEM_GROUPS.filter(
		([pem, file]) => !filled(input[pem]) && !filled(input[file])
	)
	if (missingGroups.length > 0) {
		const names = missingGroups.map(([pem, file]) => `${pem} or ${file}`).join(", ")
		messages.push(`QSIGN remote signing is missing ${names}`)
	}
	return messages
}
