/**
 * Detect Apple WebKit / Safari versions that cannot parse modern Next.js bundles
 * (private class methods, etc.). Next.js 16 defaults to Safari 16.4+; we support
 * down to Safari 15.1 via browserslist and block anything older with a static page.
 */

export type SafariVersion = { major: number; minor: number }

/** Minimum Safari/iOS WebKit we attempt to run the app on. */
export const MIN_SAFARI_VERSION: SafariVersion = { major: 15, minor: 1 }

export function parseSafariVersion(userAgent: string): SafariVersion | null {
	const ua = userAgent.trim()
	if (!ua) return null

	const isIOS = /iPhone|iPad|iPod/i.test(ua)
	const isDesktopSafari =
		/Safari\//i.test(ua) &&
		!/Chrome\//i.test(ua) &&
		!/Chromium\//i.test(ua) &&
		!/CriOS\//i.test(ua) &&
		!/FxiOS\//i.test(ua) &&
		!/EdgiOS\//i.test(ua)

	// On iOS every browser is WebKit; Version/X.Y is the Safari engine version.
	if (!isDesktopSafari && !isIOS) return null

	const match = ua.match(/Version\/(\d+)(?:\.(\d+))?/i)
	if (!match) return null

	return {
		major: Number(match[1]),
		minor: Number(match[2] ?? "0"),
	}
}

export function isSafariVersionBelow(
	version: SafariVersion,
	minimum: SafariVersion = MIN_SAFARI_VERSION
): boolean {
	if (version.major < minimum.major) return true
	if (version.major > minimum.major) return false
	return version.minor < minimum.minor
}

/** True when this UA should get the static unsupported-browser page. */
export function shouldBlockLegacySafari(userAgent: string | null | undefined): boolean {
	if (!userAgent) return false
	const version = parseSafariVersion(userAgent)
	if (!version) return false
	return isSafariVersionBelow(version)
}
