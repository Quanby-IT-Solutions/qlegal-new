export function safeLobbyRedirect(
	redirectUrl: string | null,
	appointmentId: string | null
): string {
	if (redirectUrl) {
		try {
			const parsed = new URL(redirectUrl, globalThis.location.origin)
			if (parsed.origin === globalThis.location.origin) {
				return `${parsed.pathname}${parsed.search}${parsed.hash}`
			}
		} catch {
			// Fall through to the safe lobby default.
		}
	}

	if (appointmentId) return `/appointments/${appointmentId}/lobby`
	return "/appointments"
}
