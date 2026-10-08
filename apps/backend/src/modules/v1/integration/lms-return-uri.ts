const NOTARIO_PLATFORM_ID = "notarioph"

function callbackUrl(baseUrl: string): string {
	return `${baseUrl.replace(/\/$/, "")}/sso/callback`
}

export function resolveLmsReturnUri(input: {
	platformId: string | null | undefined
	qlegalReturnUri: string | null | undefined
	notarioReturnUri: string | null | undefined
	fallbackPublicAppUrl: string
}): string {
	if (input.platformId === NOTARIO_PLATFORM_ID) {
		const notarioReturnUri = input.notarioReturnUri?.trim()
		return notarioReturnUri || callbackUrl(input.fallbackPublicAppUrl)
	}

	const qlegalReturnUri = input.qlegalReturnUri?.trim()
	return qlegalReturnUri || callbackUrl(input.fallbackPublicAppUrl)
}
