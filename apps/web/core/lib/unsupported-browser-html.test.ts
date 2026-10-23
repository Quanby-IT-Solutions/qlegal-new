import { describe, expect, it } from "vitest"

import { detectUnsupportedBrowser } from "./browser-support"
import { renderUnsupportedBrowserHtml } from "./unsupported-browser-html"

const OLD_IPHONE =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1 Mobile/15E148 Safari/604.1"

const OLD_ANDROID_CHROME =
	"Mozilla/5.0 (Linux; Android 9; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/103.0.0.0 Mobile Safari/537.36"

const EL_CAPITAN_CHROME_103 =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/103.0.0.0 Safari/537.36"

const renderFor = (userAgent: string) =>
	renderUnsupportedBrowserHtml(detectUnsupportedBrowser(userAgent))

describe("unsupported-browser page on phones", () => {
	it("renders a full page for an old iPhone rather than falling through", () => {
		const html = renderFor(OLD_IPHONE)

		expect(html).toContain("<!doctype html>")
		expect(html).toContain("width=device-width")
		expect(html).toContain("iOS 14.6")
	})

	it("never offers an iPhone a browser it cannot benefit from", () => {
		const html = renderFor(OLD_IPHONE)

		// Every browser on iOS is WebKit, so a Chrome or Firefox download is a dead
		// end — the one piece of advice this page must never give an iPhone.
		expect(html).not.toContain("google.com/chrome")
		expect(html).not.toContain("mozilla.org/firefox")
		expect(html).toContain("Settings &rsaquo; General &rsaquo; Software Update")
		expect(html).toContain("support.apple.com")
	})

	it("sends Android to the Play Store, not to a desktop installer page", () => {
		const html = renderFor(OLD_ANDROID_CHROME)

		expect(html).toContain("play.google.com/store/apps/details?id=com.android.chrome")
		expect(html).not.toContain("google.com/chrome")
		expect(html).toContain("Android 9")
		// The phone is not the blocker; an app update fixes it.
		expect(html).toContain("Play Store")
	})

	it("still gives desktop the existing browser-download advice", () => {
		const html = renderFor(EL_CAPITAN_CHROME_103)

		expect(html).toContain("macOS 10.11")
		expect(html).toContain("support.apple.com")
		expect(html).not.toContain("play.google.com")
	})

	it("falls back to generic copy with no user agent to work from", () => {
		const html = renderUnsupportedBrowserHtml(null)

		expect(html).toContain("<!doctype html>")
		expect(html).toContain("google.com/chrome")
	})
})
