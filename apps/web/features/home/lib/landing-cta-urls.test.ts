import { describe, expect, it } from "vitest"

import { env } from "@/env"

import { findEnpUrl, resolveAppUrl, startEnotarizationHref } from "./landing-cta-urls"

describe("landing-cta-urls", () => {
	it("builds find-ENP URLs from NEXT_PUBLIC_APP_URL", () => {
		const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
		expect(findEnpUrl()).toBe(`${base}/book-appointments`)
		expect(findEnpUrl("document=affidavit")).toBe(`${base}/book-appointments?document=affidavit`)
		expect(resolveAppUrl("/login")).toBe(`${base}/login`)
	})

	it("routes Start ENotarization by auth state", () => {
		expect(startEnotarizationHref(false, "/dashboard")).toBe(resolveAppUrl("/login"))
		expect(startEnotarizationHref(true, "/dashboard")).toBe("/dashboard")
		expect(startEnotarizationHref(true, "/admin")).toBe("/admin")
	})
})
