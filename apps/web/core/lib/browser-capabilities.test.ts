import { afterEach, describe, expect, it, vi } from "vitest"

import {
	canShareScreen,
	canUseBroadcastChannel,
	canUseGoogleMapsUi,
	canUseHtmlDialogElement,
	needsLegacyBrowserNotice,
	shouldRequireMeetingScreenShare,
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

	it("requires screen share only when getDisplayMedia is available", () => {
		vi.stubGlobal("navigator", { mediaDevices: {} })
		expect(canShareScreen()).toBe(false)
		expect(shouldRequireMeetingScreenShare(true)).toBe(false)

		vi.stubGlobal("navigator", {
			mediaDevices: { getDisplayMedia: vi.fn() },
		})
		expect(canShareScreen()).toBe(true)
		expect(shouldRequireMeetingScreenShare(true)).toBe(true)
		expect(shouldRequireMeetingScreenShare(false)).toBe(false)
	})
})
