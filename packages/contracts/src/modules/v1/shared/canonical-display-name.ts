export type CanonicalUserName = {
	firstName: string
	middleName: string
	lastName: string
	suffix: string | null
}

function cleanNamePart(value: string | null | undefined): string {
	return value?.trim().replace(/\s+/g, " ") ?? ""
}

/** Display string for a structured legal name. Empty parts are omitted. */
export function composeCanonicalDisplayName(name: CanonicalUserName): string {
	return [name.firstName, name.middleName, name.lastName, name.suffix]
		.map(part => cleanNamePart(part))
		.filter(Boolean)
		.join(" ")
}
