export type CanonicalUserName = {
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
}

export type StructuredNameSource = {
	firstName: string | null | undefined
	middleName?: string | null
	lastName: string | null | undefined
	suffix?: string | null
}

function clean(value: string | null | undefined): string {
	return value?.trim().replace(/\s+/g, " ") ?? ""
}

export function normalizeCanonicalUserName(input: StructuredNameSource): CanonicalUserName {
	const firstName = clean(input.firstName)
	const middleName = clean(input.middleName)
	const lastName = clean(input.lastName)
	const suffix = clean(input.suffix) || null

	if (!firstName || !lastName) {
		throw new Error("A canonical name requires a first name and last name")
	}

	return { firstName, middleName, lastName, suffix }
}

export function composeCanonicalDisplayName(name: CanonicalUserName): string {
	return [name.firstName, name.middleName, name.lastName, name.suffix]
		.map(clean)
		.filter(Boolean)
		.join(" ")
}

export function canonicalNameFromProfile(row: StructuredNameSource): CanonicalUserName {
	return normalizeCanonicalUserName(row)
}

export function canonicalNameToDocOnchainParts(name: CanonicalUserName): {
	firstName: string
	lastName: string
} {
	return {
		firstName: name.firstName,
		lastName: [name.lastName, name.suffix].filter(Boolean).join(" "),
	}
}

/** Compatibility-only parser for legacy users.name values. */
export function parseLegacyDisplayName(name: string): CanonicalUserName {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "User", middleName: "", lastName: ".", suffix: null }
	if (parts.length === 1)
		return { firstName: parts[0]!, middleName: "", lastName: ".", suffix: null }
	return {
		firstName: parts[0]!,
		middleName: parts.slice(1, -1).join(" "),
		lastName: parts.at(-1)!,
		suffix: null,
	}
}
