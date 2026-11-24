import { describe, expect, it } from "vitest"

import { env } from "@/env"

import {
	createAccountHref,
	exploreBusinessSolutionsHref,
	exploreForEnpsHref,
	findEnpNearYouHref,
	findEnpUrl,
	notariophAppUrl,
	resolveAppUrl,
	signInHref,
	startEnotarizationHref,
} from "./landing-cta-urls"

describe("landing-cta-urls", () => {
	it("builds find-ENP URLs from NEXT_PUBLIC_APP_URL", () => {
		const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
		expect(findEnpUrl()).toBe(`${base}/consultation?purpose=notarization`)
		expect(findEnpUrl("document=affidavit")).toBe(
			`${base}/consultation?purpose=notarization&document=affidavit`
		)
		expect(resolveAppUrl("/login")).toBe(`${base}/login`)
	})

	it("builds landing CTAs from NEXT_PUBLIC_NOTARIOPH_APP_URL and keeps their paths", () => {
		const base = env.NEXT_PUBLIC_NOTARIOPH_APP_URL?.replace(/\/$/, "")
		const href = (path: string) => (base ? `${base}${path}` : path)
		expect(startEnotarizationHref()).toBe(href("/consultation?purpose=notarization"))
		expect(signInHref()).toBe(href("/login"))
		expect(createAccountHref()).toBe(href("/register"))
		expect(exploreForEnpsHref()).toBe(href("/enp-commission-application"))
		expect(exploreBusinessSolutionsHref()).toBe(href("/business-electronic-notarization"))
		expect(findEnpNearYouHref()).toBe(href("/consultation?purpose=notarization"))
		expect(notariophAppUrl("/login?intent=signin&redirect=%2Ftalk-to-sales")).toBe(
			href("/login?intent=signin&redirect=%2Ftalk-to-sales")
		)
	})
})
