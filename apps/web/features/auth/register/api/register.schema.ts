import { z } from "zod"

import { PasswordPolicySchema } from "@repo/auth/password-policy"

import { RegisterMobileSchema } from "./register-mobile"

const NAME_PATTERN = /^[\p{L}\s'.-]+$/u

function requiredName(message: string) {
	return z.string().trim().min(1, message).max(255).regex(NAME_PATTERN, "Only letters are allowed")
}

/** Empty string allowed; non-empty must be letters-only. */
function optionalName(max = 255) {
	return z
		.string()
		.trim()
		.max(max)
		.refine(value => value === "" || NAME_PATTERN.test(value), {
			message: "Only letters are allowed",
		})
}

export const RegisterSchema = z.object({
	firstName: requiredName("First name is required"),
	middleName: optionalName(),
	lastName: requiredName("Last name is required"),
	suffix: optionalName(32),
	email: z.email("Please enter a valid email address"),
	mobileNumber: RegisterMobileSchema,
	password: PasswordPolicySchema,
})

export type Register = z.infer<typeof RegisterSchema>

/** Better Auth `name` + profile display string. */
export function composeRegisterDisplayName(
	data: Pick<Register, "firstName" | "middleName" | "lastName" | "suffix">
): string {
	return [data.firstName, data.middleName, data.lastName, data.suffix]
		.map(part => (typeof part === "string" ? part.trim() : ""))
		.filter(Boolean)
		.join(" ")
}
