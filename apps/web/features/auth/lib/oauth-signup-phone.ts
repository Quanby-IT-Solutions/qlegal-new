/** sessionStorage key for PH mobile captured before Google OAuth (register). */
export const OAUTH_SIGNUP_PHONE_KEY = "ql-signup-phone"

export function saveOAuthSignupPhone(phoneE164: string): void {
	try {
		sessionStorage.setItem(OAUTH_SIGNUP_PHONE_KEY, phoneE164)
	} catch {
		/* ignore quota / private mode */
	}
}

/** Returns stored E.164 phone and clears the key. */
export function takeOAuthSignupPhone(): string | null {
	try {
		const value = sessionStorage.getItem(OAUTH_SIGNUP_PHONE_KEY)?.trim() || null
		sessionStorage.removeItem(OAUTH_SIGNUP_PHONE_KEY)
		return value
	} catch {
		return null
	}
}
