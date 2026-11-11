/**
 * Local-only skip for the lobby location geocoder.
 * Active only when NODE_ENV is exactly `development` and the flag is `true`.
 * Production, test, staging, blank, and unset fail closed.
 */
export function isSessionDevRelaxLocation(
	nodeEnv: string | undefined,
	flag: string | undefined
): boolean {
	return nodeEnv === "development" && flag === "true"
}
