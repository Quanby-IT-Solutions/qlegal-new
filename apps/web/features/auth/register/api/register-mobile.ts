import { normalizePhilippineMobile, PhilippinePhoneSchema } from "@repo/contracts"

/** Client-side required Philippine mobile. Same schema the email sign-up API reads as `mobileNumber`. */
export const RegisterMobileSchema = PhilippinePhoneSchema

/**
 * Normalize a register-form mobile number to `+639XXXXXXXXX`.
 * Throws the shared schema message when the value is missing or not a Philippine mobile.
 */
export function normalizeRegisterMobile(value: string): string {
	const parsed = RegisterMobileSchema.safeParse(value)
	if (!parsed.success) {
		throw new Error(parsed.error.issues[0]?.message ?? "Contact number is required")
	}
	const normalized = normalizePhilippineMobile(parsed.data)
	if (!normalized) {
		throw new Error("Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)")
	}
	return normalized
}
