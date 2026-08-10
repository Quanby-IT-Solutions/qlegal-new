import { afterEach, describe, expect, it, vi } from "vitest"

import {
	canUseBroadcastChannel,
	canUseGoogleMapsUi,
	canUseHtmlDialogElement,
	needsLegacyBrowserNotice,
} from "./browser-capabilities"

describe("browser-capabilities", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("returns false when BroadcastChannel / HTMLDialogElement are missing", () => {
		vi.stubGlobal("window", {})
		expect(canUseBroadcastChannel()).toBe(false)
		expect(canUseHtmlDialogElement()).toBe(false)
		expect(canUseGoogleMapsUi()).toBe(false)
		expect(needsLegacyBrowserNotice()).toBe(true)
	})

	it("returns true when both APIs exist", () => {
		vi.stubGlobal("window", {
			BroadcastChannel: function BroadcastChannel() {},
			HTMLDialogElement: function HTMLDialogElement() {},
		})
		expect(canUseBroadcastChannel()).toBe(true)
		expect(canUseHtmlDialogElement()).toBe(true)
		expect(canUseGoogleMapsUi()).toBe(true)
		expect(needsLegacyBrowserNotice()).toBe(false)
	})
})
