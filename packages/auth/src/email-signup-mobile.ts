import { APIError } from "better-auth/api"

import { normalizePhilippineMobile, PhilippinePhoneSchema } from "@repo/contracts"

/**
 * JSON field on `POST /sign-up/email`. Google sign-up does not send or read it.
 * The web register forms use the same name.
 */
export const EMAIL_SIGNUP_MOBILE_FIELD = "mobileNumber"

const EMAIL_SIGNUP_PATH = "/sign-up/email"

export function isEmailSignUpPath(path: string | null | undefined): boolean {
	return path === EMAIL_SIGNUP_PATH
}

function mobileRaw(body: unknown): unknown {
	if (!body || typeof body !== "object") return undefined
	return (body as Record<string, unknown>)[EMAIL_SIGNUP_MOBILE_FIELD]
}

/**
 * Error from the shared Philippine mobile schema, or null when the body is acceptable.
 * Missing and non-strings use the schema's required message.
 */
export function emailSignUpMobileError(body: unknown): string | null {
	const raw = mobileRaw(body)
	const parsed = PhilippinePhoneSchema.safeParse(typeof raw === "string" ? raw : "")
	if (parsed.success) return null
	return parsed.error.issues[0]?.message ?? "Contact number is required"
}

/** E.164 `+639XXXXXXXXX` from an email sign-up body, or null when the field is absent or invalid. */
export function normalizeEmailSignUpMobile(body: unknown): string | null {
	const raw = mobileRaw(body)
	if (typeof raw !== "string") return null
	return normalizePhilippineMobile(raw)
}

/** Reject a missing or invalid mobile on the email sign-up body. Returns the normalized number. */
export function requireEmailSignUpMobile(body: unknown): string {
	const message = emailSignUpMobileError(body)
	if (message) throw new APIError("BAD_REQUEST", { message })
	const normalized = normalizeEmailSignUpMobile(body)
	if (!normalized) {
		throw new APIError("BAD_REQUEST", { message: "Contact number is required" })
	}
	return normalized
}

/**
 * Phone to store on `users.phone_e164` while creating an account.
 * Only the email/password sign-up path is checked; Google and other creates return null.
 */
export function emailSignUpPhoneForInsert(
	context: { path?: string | null; body?: unknown } | null | undefined
): string | null {
	if (!isEmailSignUpPath(context?.path)) return null
	return requireEmailSignUpMobile(context?.body)
}
