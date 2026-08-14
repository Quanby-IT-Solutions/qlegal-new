type AuthClientError = {
	code?: string | null
	message?: string | null
} | null

function errorText(error: AuthClientError): string {
	return `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase()
}

export function isUserAlreadyExistsError(error: AuthClientError): boolean {
	const text = errorText(error)
	return text.includes("already exists") || text.includes("user_already_exists")
}

/**
 * Landing operator login tries sign-in, then sign-up for first-run bootstrap.
 * If the account already exists, sign-up must not surface that as the UI error —
 * the original sign-in failure (usually a wrong password) is the real issue.
 */
export function operatorLandingAuthError(
	signInError: AuthClientError,
	signUpError: AuthClientError,
	fallback: string
): Error {
	if (isUserAlreadyExistsError(signUpError)) {
		return new Error("Invalid username or password.")
	}
	const message = signUpError?.message || signInError?.message || fallback
	if (/invalid|credential|password|email|user/i.test(message)) {
		return new Error("Invalid username or password.")
	}
	return new Error(message)
}
