import { describe, expect, it } from "vitest"

import {
	detectUnsupportedBrowser,
	parseLegacyMacOsVersion,
	shouldBlockUnsupportedBrowser,
} from "./browser-support"

/** The reported client: a 2015-era iMac on El Capitan, capped at Chrome 103. */
const EL_CAPITAN_CHROME_103 =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/103.0.0.0 Safari/537.36"

const MODERN_MAC_CHROME =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

describe("detectUnsupportedBrowser", () => {
	it("blocks the client's Chrome 103 on macOS 10.11 and names the OS as the blocker", () => {
		const info = detectUnsupportedBrowser(EL_CAPITAN_CHROME_103)

		expect(info).toEqual({
			engine: "chromium",
			name: "Google Chrome",
			version: "103",
			platform: "macos",
			osVersion: "10.11",
			// Chrome 104 dropped macOS 10.11, so "update Chrome" is a dead end here.
			osIsBlocker: true,
		})
	})

	it("blocks old Chrome on a modern OS without blaming the OS", () => {
		const info = detectUnsupportedBrowser(
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36"
		)

		expect(info?.version).toBe("104")
		expect(info?.osIsBlocker).toBe(false)
	})

	it("allows Chrome at and above the browserslist floor", () => {
		expect(shouldBlockUnsupportedBrowser(MODERN_MAC_CHROME)).toBe(false)
		expect(
			shouldBlockUnsupportedBrowser(
				"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/111.0.0.0 Safari/537.36"
			)
		).toBe(false)
	})

	it("names other Chromium brands from their own token", () => {
		expect(
			detectUnsupportedBrowser(
				"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/103.0.0.0 Safari/537.36 Edg/103.0.1264.37"
			)?.name
		).toBe("Microsoft Edge")
	})

	it("still blocks legacy Safari", () => {
		const info = detectUnsupportedBrowser(
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/11.1 Safari/605.1.15"
		)

		expect(info?.engine).toBe("safari")
		expect(info?.version).toBe("11.1")
	})

	it("reads iOS Chrome as WebKit, not as a Chromium milestone", () => {
		// CriOS carries `Chrome/103` but is really iOS 16 WebKit — supported.
		const ua =
			"Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/103.0.5060.63 Mobile/15E148 Safari/604.1"

		expect(shouldBlockUnsupportedBrowser(ua)).toBe(false)
	})

	it("never blocks crawlers, which would deindex the public site", () => {
		expect(
			shouldBlockUnsupportedBrowser(
				"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/103.0.0.0 Safari/537.36"
			)
		).toBe(false)
	})

	it("treats an unreadable or absent user agent as supported", () => {
		expect(shouldBlockUnsupportedBrowser(null)).toBe(false)
		expect(shouldBlockUnsupportedBrowser("")).toBe(false)
		expect(shouldBlockUnsupportedBrowser("curl/8.4.0")).toBe(false)
	})
})

describe("parseLegacyMacOsVersion", () => {
	it("reads a genuinely old macOS", () => {
		expect(parseLegacyMacOsVersion(EL_CAPITAN_CHROME_103)).toBe("10.11")
	})

	it("ignores the frozen 10_15_7 that modern macOS reports", () => {
		expect(parseLegacyMacOsVersion(MODERN_MAC_CHROME)).toBeNull()
	})

	it("ignores Big Sur and later", () => {
		expect(
			parseLegacyMacOsVersion(
				"Mozilla/5.0 (Macintosh; Intel Mac OS X 11_2_3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
			)
		).toBeNull()
	})

	it("returns null for non-Mac platforms", () => {
		expect(parseLegacyMacOsVersion("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBeNull()
	})
})

describe("macOS cutoff", () => {
	const chromeOn = (macOs: string, version = "103") =>
		`Mozilla/5.0 (Macintosh; Intel Mac OS X ${macOs}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`

	it("calls the OS a hard blocker only at 10.11 and below", () => {
		// 10.11: Chrome caps at 103, Firefox at 78 ESR — nothing reaches our floor.
		expect(detectUnsupportedBrowser(chromeOn("10_11_6"))?.osIsBlocker).toBe(true)
		expect(detectUnsupportedBrowser(chromeOn("10_10_5"))?.osIsBlocker).toBe(true)
	})

	it("does not blame the OS where a supported browser is still installable", () => {
		// 10.12: Firefox ESR 115 installs and clears 111.
		expect(detectUnsupportedBrowser(chromeOn("10_12_6"))?.osIsBlocker).toBe(false)
		// 10.13/10.14: Chrome goes to 116.
		expect(detectUnsupportedBrowser(chromeOn("10_13_6"))?.osIsBlocker).toBe(false)
		expect(detectUnsupportedBrowser(chromeOn("10_14_6"))?.osIsBlocker).toBe(false)
	})

	it("does not blame the OS for legacy Safari on a Mac that can run Chrome", () => {
		const info = detectUnsupportedBrowser(
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_13_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/11.1 Safari/605.1.15"
		)
		expect(info?.engine).toBe("safari")
		expect(info?.osIsBlocker).toBe(false)
	})
})

describe("phones", () => {
	const iphone = (iosVersion: string, tail = "Version/15.0 Mobile/15E148 Safari/604.1") =>
		`Mozilla/5.0 (iPhone; CPU iPhone OS ${iosVersion} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${tail}`

	const androidChrome = (chrome: string, androidVersion = "9") =>
		`Mozilla/5.0 (Linux; Android ${androidVersion}; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome}.0.0.0 Mobile Safari/537.36`

	it("blocks an old iPhone and always names iOS as the blocker", () => {
		const info = detectUnsupportedBrowser(iphone("14_6", "Version/14.1 Mobile/15E148 Safari/604.1"))

		expect(info).toEqual({
			engine: "safari",
			name: "Safari",
			version: "14.6",
			platform: "ios",
			osVersion: "14.6",
			// Every browser on iOS is WebKit, so no install can route around it.
			osIsBlocker: true,
		})
	})

	it("blocks an old iPhone even when the UA carries no Version token", () => {
		// Chrome for iOS, and the in-app browsers inside Facebook and Instagram, omit
		// `Version/` entirely. Reading WebKit alone would wave these straight through.
		expect(
			shouldBlockUnsupportedBrowser(iphone("14_6", "CriOS/120.0.0.0 Mobile/15E148 Safari/604.1"))
		).toBe(true)
		expect(
			shouldBlockUnsupportedBrowser(
				iphone("13_7", "Mobile/15E148 Safari/604.1 [FBAN/FBIOS;FBDV/iPhone10,4]")
			)
		).toBe(true)
	})

	it("names the iOS browser brand without implying a different engine", () => {
		expect(detectUnsupportedBrowser(iphone("14_6", "CriOS/120.0.0.0 Mobile/15E148"))?.name).toBe(
			"Chrome"
		)
		expect(detectUnsupportedBrowser(iphone("14_6", "FxiOS/120.0 Mobile/15E148"))?.name).toBe(
			"Firefox"
		)
	})

	it("allows iOS at and above the floor", () => {
		expect(shouldBlockUnsupportedBrowser(iphone("15_1"))).toBe(false)
		expect(shouldBlockUnsupportedBrowser(iphone("17_4"))).toBe(false)
		// 15.0 is below the browserslist floor of 15.1.
		expect(shouldBlockUnsupportedBrowser(iphone("15_0"))).toBe(true)
	})

	it("reads an iPad, which reports `CPU OS` rather than `CPU iPhone OS`", () => {
		const ua =
			"Mozilla/5.0 (iPad; CPU OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1 Mobile/15E148 Safari/604.1"

		expect(detectUnsupportedBrowser(ua)?.osVersion).toBe("14.6")
		expect(detectUnsupportedBrowser(ua)?.platform).toBe("ios")
	})

	it("blocks old Chrome on Android without blaming the phone", () => {
		const info = detectUnsupportedBrowser(androidChrome("103"))

		expect(info).toEqual({
			engine: "chromium",
			name: "Google Chrome",
			version: "103",
			platform: "android",
			osVersion: "9",
			// Chrome updates from the Play Store independently of the OS version.
			osIsBlocker: false,
		})
	})

	it("allows a current Chrome on an old Android, which is the common case", () => {
		expect(shouldBlockUnsupportedBrowser(androidChrome("131", "8.0"))).toBe(false)
	})

	it("names Samsung Internet, which carries its own token alongside Chrome", () => {
		expect(
			detectUnsupportedBrowser(
				"Mozilla/5.0 (Linux; Android 9; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/10.1 Chrome/71.0.3578.99 Mobile Safari/537.36"
			)?.name
		).toBe("Samsung Internet")
	})
})
