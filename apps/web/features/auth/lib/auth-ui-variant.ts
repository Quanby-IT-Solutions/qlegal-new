/** Auth UI comparison variants. Default = current redesign; classic = qlegal-gorriceta split layout. */
export type AuthUiVariant = "current" | "classic"

export const AUTH_UI_QUERY_KEY = "ui"
export const AUTH_UI_STORAGE_KEY = "ql-auth-ui-variant"

export function parseAuthUiVariant(raw: string | null | undefined): AuthUiVariant {
	if (raw === "classic" || raw === "v1") return "classic"
	return "current"
}

export function readStoredAuthUiVariant(): AuthUiVariant {
	if (typeof window === "undefined") return "current"
	try {
		return parseAuthUiVariant(window.localStorage.getItem(AUTH_UI_STORAGE_KEY))
	} catch {
		return "current"
	}
}

export function storeAuthUiVariant(variant: AuthUiVariant) {
	try {
		window.localStorage.setItem(AUTH_UI_STORAGE_KEY, variant)
	} catch {
		/* ignore */
	}
}

export function authUiQueryValue(variant: AuthUiVariant): string {
	return variant === "classic" ? "classic" : "current"
}

/** Build /login or /register href while preserving redirect + ui preview query params. */
export function buildAuthModeHref(
	mode: "login" | "register",
	options?: {
		redirect?: string | null
		ui?: AuthUiVariant | null
	}
): `/${string}` {
	const base = mode === "register" ? "/register" : "/login"
	const params = new URLSearchParams()
	if (options?.redirect) params.set("redirect", options.redirect)
	if (options?.ui) params.set(AUTH_UI_QUERY_KEY, authUiQueryValue(options.ui))
	const qs = params.toString()
	return (qs ? `${base}?${qs}` : base) as `/${string}`
}
