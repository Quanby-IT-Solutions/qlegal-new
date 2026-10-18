import {
	listNotarialCertificateFields,
	missingNotarialCertificateFields,
	type UserProfile,
} from "@repo/contracts"

export type NotarialCredentialField = {
	label: string
	value: string | null | undefined
}

/**
 * The credentials a notarial certificate prints.
 *
 * The list itself lives in `@repo/contracts`, because the server refuses a notarial act
 * while any of it is blank and the two must not disagree about what "complete" means.
 */
export function listNotarialCredentialFields(profile: UserProfile): NotarialCredentialField[] {
	return listNotarialCertificateFields(profile).map(field => ({
		label: field.label,
		value: profile[field.key] ?? null,
	}))
}

export function missingNotarialCredentialFields(profile: UserProfile): NotarialCredentialField[] {
	return missingNotarialCertificateFields(profile).map(field => ({
		label: field.label,
		value: profile[field.key] ?? null,
	}))
}

export function isNotarialCredentialsComplete(profile: UserProfile): boolean {
	return missingNotarialCredentialFields(profile).length === 0
}
