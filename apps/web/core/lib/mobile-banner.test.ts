import { afterEach, describe, expect, it, vi } from "vitest"

import {
	dismissMobileBanner,
	getMobileBanners,
	POPUP_BLOCKED_BANNER_ID,
	showMobileBanner,
	showPopupBlockedBanner,
	subscribeMobileBanners,
} from "./mobile-banner"

afterEach(() => {
	dismissMobileBanner("a")
	dismissMobileBanner("b")
	dismissMobileBanner(POPUP_BLOCKED_BANNER_ID)
	window.innerWidth = 1024
})

describe("showMobileBanner", () => {
	it("shows nothing on desktop", () => {
		showMobileBanner({ id: "a", title: "Failed" })

		expect(getMobileBanners()).toEqual([])
	})

	it("shows a banner below 768px and replaces one with the same id", () => {
		window.innerWidth = 767

		showMobileBanner({ id: "a", title: "First" })
		showMobileBanner({ id: "b", title: "Other" })
		showMobileBanner({ id: "a", title: "Second" })

		expect(getMobileBanners().map(banner => banner.title)).toEqual(["Second", "Other"])
	})

	it("is desktop at 768px", () => {
		window.innerWidth = 768

		showMobileBanner({ id: "a", title: "Failed" })

		expect(getMobileBanners()).toEqual([])
	})

	it("tells subscribers when a banner shows and when it goes", () => {
		window.innerWidth = 500
		const listener = vi.fn()
		const unsubscribe = subscribeMobileBanners(listener)

		showMobileBanner({ id: "a", title: "Failed" })
		dismissMobileBanner("a")
		dismissMobileBanner("a")
		unsubscribe()
		showMobileBanner({ id: "a", title: "Failed" })

		expect(listener).toHaveBeenCalledTimes(2)
	})
})

describe("showPopupBlockedBanner", () => {
	it("offers an Open action that runs the retry", () => {
		window.innerWidth = 500
		const open = vi.fn()

		showPopupBlockedBanner(open)
		const banner = getMobileBanners().find(item => item.id === POPUP_BLOCKED_BANNER_ID)
		banner?.action?.onClick()

		expect(banner?.title).toBe("Pop-up blocked")
		expect(banner?.action?.label).toBe("Open")
		expect(open).toHaveBeenCalledTimes(1)
	})
})
