import {
	canonicalNameToDocOnchainParts,
	parseLegacyDisplayName,
	type CanonicalUserName,
} from "./canonical-user-name"

export function resolveDoconchainName(input: {
	userName: string
	canonical?: CanonicalUserName | null
	enp?: CanonicalUserName | null
	client?: CanonicalUserName | null
}): { firstName: string; lastName: string } {
	const selected =
		input.enp ?? input.canonical ?? input.client ?? parseLegacyDisplayName(input.userName)
	return canonicalNameToDocOnchainParts(selected)
}

export function resolveSealName(
	sealDisplayName: string | null | undefined,
	enp: CanonicalUserName | null | undefined,
	canonical: CanonicalUserName | null | undefined
): string {
	const explicit = sealDisplayName?.trim()
	if (explicit) return explicit
	const selected = enp ?? canonical
	if (selected) {
		return [selected.firstName, selected.middleName, selected.lastName, selected.suffix]
			.filter(Boolean)
			.join(" ")
	}
	return ""
}
