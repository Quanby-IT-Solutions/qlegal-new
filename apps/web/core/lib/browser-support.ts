/**
 * Server-side user-agent gate for browsers below our build baseline.
 *
 * The baseline is set by `browserslist` in `package.json` (chrome/edge/firefox >= 111,
 * safari/ios >= 15.1) and ultimately by Tailwind v4, which compiles to `oklch()`,
 * `color-mix()` and `dvh` units. Below Chrome 111 those degrade silently rather than
 * failing loudly: `color-mix()` opacity modifiers (`bg-primary/10`) fall back to the
 * *solid* colour, and `min-h-dvh` is dropped entirely — so the app renders as a
 * half-height page covered in solid brand-purple blocks instead of tinted ones.
 * It looks like a broken design, not an outdated browser, so we block and explain.
 *
 * Phones are gated on the same floor, but the *remedy* differs by platform, which is
 * why `platform` is part of the result rather than left for the page to re-derive:
 *
 * - **iOS** — every browser is WebKit, Chrome and Firefox included, so the iOS version
 *   decides and no browser install can route around it. Always a hard blocker.
 * - **Android** — Chrome updates from the Play Store independently of the OS, so an old
 *   Chrome is nearly always fixable without touching the Android version.
 *
 * @see unsupported-browser-html.ts for the page these users receive.
 */

import {
	isSafariVersionBelow,
	parseSafariVersion,
	type SafariVersion,
} from "@/core/lib/safari-version"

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

/** Device family, which decides what the user can actually *do* about the block. */
export type BlockedPlatform = "ios" | "android" | "macos" | "other"

export type UnsupportedBrowser = {
	/** Engine family we matched. */
	engine: "chromium" | "safari"
	/** Display name — "Google Chrome", "Microsoft Edge", "Safari". */
	name: string
	/** Human-readable detected version, e.g. "103" or "14.1". */
	version: string
	/** Device family the UA came from. Decides which remedy the page offers. */
	platform: BlockedPlatform
	/**
	 * OS version when the UA exposes a usable one: macOS `"10.11"`, iOS `"14.6"`,
	 * Android `"9"`. Null on a privacy-frozen or unreadable UA.
	 */
	osVersion: string | null
	/**
	 * True when the OS itself is the blocker, so "download another browser" is a dead
	 * end and the user must update the device first. Always true on iOS, where every
	 * browser is WebKit; on macOS only below 10.12, where no current browser installs.
	 */
	osIsBlocker: boolean
}

/** Crawlers must never receive the block page — it would deindex the public site. */
const BOT_PATTERN =
	/bot\b|crawler|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|pinterest|vkshare|whatsapp|telegrambot|discordbot|lighthouse|pagespeed|gtmetrix|headlesschrome/i

function detectPlatform(userAgent: string): BlockedPlatform {
	// iOS user agents also carry "like Mac OS X", so they must be matched first.
	if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios"
	if (/Android/i.test(userAgent)) return "android"
	if (/Mac OS X|Macintosh/i.test(userAgent)) return "macos"
	return "other"
}

function parseChromiumVersion(userAgent: string): number | null {
	// Every Chromium brand (Chrome, Edge, Brave, Opera, Vivaldi, Electron) carries
	// a truthful `Chrome/NNN`. On iOS, `CriOS`/`EdgiOS` are WebKit — handled by the
	// iOS path — so they must not be read as Chromium milestones here.
	if (/CriOS\/|EdgiOS\/|OPiOS\/|FxiOS\//i.test(userAgent)) return null

	const match = userAgent.match(/Chrome\/(\d+)/i)
	if (!match) return null

	const major = Number(match[1])
	return Number.isFinite(major) ? major : null
}

function chromiumBrandName(userAgent: string): string {
	if (/Edg(?:e|A|iOS)?\//i.test(userAgent)) return "Microsoft Edge"
	if (/SamsungBrowser\//i.test(userAgent)) return "Samsung Internet"
	if (/OPR\/|Opera/i.test(userAgent)) return "Opera"
	if (/Vivaldi/i.test(userAgent)) return "Vivaldi"
	return "Google Chrome"
}

/** Brand shown on iOS. All of them are WebKit; only the label differs. */
function iosBrowserName(userAgent: string): string {
	if (/CriOS\//i.test(userAgent)) return "Chrome"
	if (/FxiOS\//i.test(userAgent)) return "Firefox"
	if (/EdgiOS\//i.test(userAgent)) return "Edge"
	if (/OPiOS\/|OPT\//i.test(userAgent)) return "Opera"
	return "Safari"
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
 * Reads the OS version from an iOS user agent: iPhone and iPod report
 * `CPU iPhone OS 14_6`, iPad reports `CPU OS 14_6`.
 */
export function parseIosVersion(userAgent: string): SafariVersion | null {
	if (!/iPhone|iPad|iPod/i.test(userAgent)) return null

	const match = userAgent.match(/CPU (?:iPhone )?OS (\d+)(?:[._](\d+))?/i)
	if (!match) return null

	const major = Number(match[1])
	const minor = Number(match[2] ?? "0")
	if (!Number.isFinite(major) || !Number.isFinite(minor)) return null

	return { major, minor }
}

/** Reads `Android 9` / `Android 13` for display. Null when the UA omits it. */
export function parseAndroidVersion(userAgent: string): string | null {
	const match = userAgent.match(/Android (\d+(?:\.\d+)?)/i)
	return match?.[1] ?? null
}

/**
 * iOS is gated on the OS version, not the browser version.
 *
 * iOS and its WebKit share a version line — iOS 15.1 ships Safari 15.1 — so the Safari
 * floor doubles as the iOS floor and there is only one number to keep in step. Reading
 * the OS directly also catches the UAs that omit a `Version/` token altogether: Chrome
 * and Firefox for iOS, and the in-app browsers inside Facebook, Instagram and
 * Messenger. Those are a large share of real phone traffic, and gating them on the
 * missing token alone would wave an old iPhone through to a page it cannot render.
 */
function detectUnsupportedIos(userAgent: string): UnsupportedBrowser | null {
	const name = iosBrowserName(userAgent)
	const ios = parseIosVersion(userAgent)

	if (ios) {
		if (!isSafariVersionBelow(ios)) return null

		const osVersion = `${ios.major}.${ios.minor}`
		return {
			engine: "safari",
			name,
			version: osVersion,
			platform: "ios",
			osVersion,
			// Every browser on iOS is WebKit, so installing one changes nothing.
			osIsBlocker: true,
		}
	}

	// No readable OS version: fall back to the WebKit version where the UA exposes one.
	const safari = parseSafariVersion(userAgent)
	if (!safari || !isSafariVersionBelow(safari)) return null

	return {
		engine: "safari",
		name,
		version: `${safari.major}.${safari.minor}`,
		platform: "ios",
		osVersion: null,
		osIsBlocker: true,
	}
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

	const platform = detectPlatform(userAgent)
	if (platform === "ios") return detectUnsupportedIos(userAgent)

	const chromium = parseChromiumVersion(userAgent)
	if (chromium !== null) {
		if (chromium >= MIN_CHROMIUM_VERSION) return null

		const osVersion =
			platform === "android" ? parseAndroidVersion(userAgent) : parseLegacyMacOsVersion(userAgent)

		return {
			engine: "chromium",
			name: chromiumBrandName(userAgent),
			version: String(chromium),
			platform,
			osVersion,
			// On Android, Chrome updates from the Play Store independently of the OS, so
			// the browser is the blocker and the fix is one update away. Only macOS can
			// put the remedy out of reach entirely.
			osIsBlocker: platform === "macos" && macOsBlocksEveryBrowser(osVersion),
		}
	}

	const safari = parseSafariVersion(userAgent)
	if (safari && isSafariVersionBelow(safari)) {
		const osVersion = parseLegacyMacOsVersion(userAgent)
		return {
			engine: "safari",
			name: "Safari",
			version: `${safari.major}.${safari.minor}`,
			platform,
			osVersion,
			// Safari ships with the OS, so an old Safari always implies an old OS.
			// That is only a *hard* blocker where Chrome and Firefox are out of
			// reach too — otherwise the fix is simply to install one of them.
			osIsBlocker: macOsBlocksEveryBrowser(osVersion),
		}
	}

	return null
}

/** True when this request should get the static unsupported-browser page. */
export function shouldBlockUnsupportedBrowser(userAgent: string | null | undefined): boolean {
	return detectUnsupportedBrowser(userAgent) !== null
}
