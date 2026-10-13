import { z } from "zod"

export const PASSWORD_MIN_LENGTH = 6
export const PASSWORD_MAX_LENGTH = 128

export interface PasswordRequirement {
	id: "length" | "number" | "symbol" | "uppercase" | "lowercase"
	label: string
	test: (password: string) => boolean
}

export const PASSWORD_REQUIREMENTS: readonly PasswordRequirement[] = [
	{
		id: "length",
		label: `At least ${PASSWORD_MIN_LENGTH} characters`,
		test: password => password.length >= PASSWORD_MIN_LENGTH,
	},
	{ id: "number", label: "At least one number", test: password => /[0-9]/.test(password) },
	{
		id: "symbol",
		label: "At least one symbol (e.g. ! @ # $)",
		test: password => /[^A-Za-z0-9\s]/.test(password),
	},
	{ id: "uppercase", label: "One uppercase letter", test: password => /[A-Z]/.test(password) },
	{ id: "lowercase", label: "One lowercase letter", test: password => /[a-z]/.test(password) },
]

export function getUnmetPasswordRequirements(password: string): PasswordRequirement[] {
	return PASSWORD_REQUIREMENTS.filter(requirement => !requirement.test(password))
}

/** Returns a user-facing error for the first unmet rule, or `null` when the password is acceptable. */
export function getPasswordPolicyError(password: string): string | null {
	if (password.length > PASSWORD_MAX_LENGTH) {
		return `Password must be at most ${PASSWORD_MAX_LENGTH} characters`
	}
	const unmet = getUnmetPasswordRequirements(password)
	if (unmet.length === 0) return null
	return `Password must include: ${unmet.map(requirement => requirement.label.toLowerCase()).join(", ")}`
}

export const PasswordPolicySchema = z.string().superRefine((password, ctx) => {
	const message = getPasswordPolicyError(password)
	if (message) ctx.addIssue({ code: "custom", message })
})
