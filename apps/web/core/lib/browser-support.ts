/**
 * Server-side user-agent gate for browsers below our build baseline.
 *
 * The baseline is set by `browserslist` in `package.json` (chrome/edge/firefox >= 111,
 * safari >= 15.1) and ultimately by Tailwind v4, which compiles to `oklch()`,
 * `color-mix()` and `dvh` units. Below Chrome 111 those degrade silently rather than
 * failing loudly: `color-mix()` opacity modifiers (`bg-primary/10`) fall back to the
 * *solid* colour, and `min-h-dvh` is dropped entirely — so the app renders as a
 * half-height page covered in solid brand-purple blocks instead of tinted ones.
 * It looks like a broken design, not an outdated browser, so we block and explain.
 *
 * @see unsupported-browser-html.ts for the page these users receive.
 */

import { isSafariVersionBelow, parseSafariVersion } from "@/core/lib/safari-version"

/** Minimum Chromium milestone. Matches `browserslist` in package.json. */
export const MIN_CHROMIUM_VERSION = 111

/**
 * macOS versions at or above this report a frozen `10_15_7` in the UA, so a value
 * *below* it is a genuinely old OS rather than a privacy-frozen modern one.
 */
const MACOS_UA_FREEZE_MINOR = 15

/**
 * The newest macOS 10.x on which *no* browser can reach our baseline.
 *
 * Browser vendors drop old macOS at different points, and only the last one out
 * matters. On 10.12 Sierra, Firefox ESR 115 still installs and clears our floor of
 * 111. On 10.11 El Capitan nothing does: Chrome stops at 103 (104 dropped 10.11),
 * Safari at 11.1, and Firefox at 78 ESR. So 10.11 and below is the point where
 * "install a different browser" stops being advice the user can act on.
 */
const MAX_MACOS_WITH_NO_SUPPORTED_BROWSER = 11

export type UnsupportedBrowser = {
	/** Engine family we matched. */
	engine: "chromium" | "safari"
	/** Display name — "Google Chrome", "Microsoft Edge", "Safari". */
	name: string
	/** Human-readable detected version, e.g. "103" or "14.1". */
	version: string
	/** Detected macOS major.minor, when the UA exposes a pre-freeze value. */
	macOsVersion: string | null
	/**
	 * True when the OS itself is the blocker: no browser available for this macOS
	 * reaches our baseline, so "download Chrome" is a dead end and the user must
	 * update macOS first. False means a supported browser is still installable.
	 */
	osIsBlocker: boolean
}

/** Crawlers must never receive the block page — it would deindex the public site. */
const BOT_PATTERN =
	/bot\b|crawler|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|pinterest|vkshare|whatsapp|telegrambot|discordbot|lighthouse|pagespeed|gtmetrix|headlesschrome/i

function parseChromiumVersion(userAgent: string): number | null {
	// Every Chromium brand (Chrome, Edge, Brave, Opera, Vivaldi, Electron) carries
	// a truthful `Chrome/NNN`. On iOS, `CriOS`/`EdgiOS` are WebKit — handled by the
	// Safari path — so they must not be read as Chromium milestones here.
	if (/CriOS\/|EdgiOS\/|OPiOS\/|FxiOS\//i.test(userAgent)) return null

	const match = userAgent.match(/Chrome\/(\d+)/i)
	if (!match) return null

	const major = Number(match[1])
	return Number.isFinite(major) ? major : null
}

function chromiumBrandName(userAgent: string): string {
	if (/Edg(?:e|A|iOS)?\//i.test(userAgent)) return "Microsoft Edge"
	if (/OPR\/|Opera/i.test(userAgent)) return "Opera"
	if (/Vivaldi/i.test(userAgent)) return "Vivaldi"
	return "Google Chrome"
}

function macOsBlocksEveryBrowser(macOsVersion: string | null): boolean {
	if (!macOsVersion) return false
	const minor = Number(macOsVersion.split(".")[1])
	return Number.isFinite(minor) && minor <= MAX_MACOS_WITH_NO_SUPPORTED_BROWSER
}

/**
 * Reads `Mac OS X 10_11_6` style tokens. Returns null on non-Mac UAs and on the
 * frozen `10_15_7`/`11_0_0`-and-later values, which tell us nothing useful.
 */
export function parseLegacyMacOsVersion(userAgent: string): string | null {
	const match = userAgent.match(/Mac OS X (\d+)[._](\d+)/i)
	if (!match) return null

	const major = Number(match[1])
	const minor = Number(match[2])
	if (!Number.isFinite(major) || !Number.isFinite(minor)) return null

	// Big Sur and later report `11_x`+ (or are masked as 10_15_7) — not legacy.
	if (major !== 10) return null
	if (minor >= MACOS_UA_FREEZE_MINOR) return null

	return `${major}.${minor}`
}

/**
 * Identifies a browser we cannot render on, or null when it is supported
 * (or when we cannot tell, which we treat as supported — a false block is
 * far worse than a broken render).
 */
export function detectUnsupportedBrowser(
	userAgent: string | null | undefined
): UnsupportedBrowser | null {
	if (!userAgent) return null
	if (BOT_PATTERN.test(userAgent)) return null

	const chromium = parseChromiumVersion(userAgent)
	if (chromium !== null) {
		if (chromium >= MIN_CHROMIUM_VERSION) return null

		const macOsVersion = parseLegacyMacOsVersion(userAgent)
		return {
			engine: "chromium",
			name: chromiumBrandName(userAgent),
			version: String(chromium),
			macOsVersion,
			osIsBlocker: macOsBlocksEveryBrowser(macOsVersion),
		}
	}

	const safari = parseSafariVersion(userAgent)
	if (safari && isSafariVersionBelow(safari)) {
		const macOsVersion = parseLegacyMacOsVersion(userAgent)
		return {
			engine: "safari",
			name: "Safari",
			version: `${safari.major}.${safari.minor}`,
			macOsVersion,
			// Safari ships with the OS, so an old Safari always implies an old OS.
			// That is only a *hard* blocker where Chrome and Firefox are out of
			// reach too — otherwise the fix is simply to install one of them.
			osIsBlocker: macOsBlocksEveryBrowser(macOsVersion),
		}
	}

	return null
}

/** True when this request should get the static unsupported-browser page. */
export function shouldBlockUnsupportedBrowser(userAgent: string | null | undefined): boolean {
	return detectUnsupportedBrowser(userAgent) !== null
}
