export const PENDING_EMAIL_VERIFICATION_KEY = "qlegal-pending-email-verification"

export function savePendingEmailVerification(email: string): void {
	try {
		sessionStorage.setItem(PENDING_EMAIL_VERIFICATION_KEY, email.trim().toLowerCase())
	} catch {
		/* private mode / quota */
	}
}

export function readPendingEmailVerification(): string | null {
	try {
		return sessionStorage.getItem(PENDING_EMAIL_VERIFICATION_KEY)
	} catch {
		return null
	}
}

export function clearPendingEmailVerification(): void {
	try {
		sessionStorage.removeItem(PENDING_EMAIL_VERIFICATION_KEY)
	} catch {
		/* private mode / quota */
	}
}

export function isEmailNotVerifiedAuthError(
	error: {
		code?: string | null
		message?: string | null
	} | null
): boolean {
	if (!error) return false
	const code = error.code ?? ""
	const message = error.message ?? ""
	return code === "EMAIL_NOT_VERIFIED" || /email.?not.?verified/i.test(message)
}
