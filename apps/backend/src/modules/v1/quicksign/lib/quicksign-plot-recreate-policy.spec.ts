import * as fs from "fs"

import { shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate } from "./quicksign-plot-recreate-policy"

describe("FIX-120523 shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate", () => {
	it("clears only after a pre-signed draft was actually recreated", () => {
		expect(
			shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate({
				isPreSigned: true,
				didRecreateDraft: true,
			})
		).toBe(true)
	})

	it("does not clear on a routine pre-signed plot of a still-valid project", () => {
		expect(
			shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate({
				isPreSigned: true,
				didRecreateDraft: false,
			})
		).toBe(false)
	})

	it("does not clear after a live-signing recreate (other open tabs would SESSION-END)", () => {
		expect(
			shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate({
				isPreSigned: false,
				didRecreateDraft: true,
			})
		).toBe(false)
	})
})

describe("FIX-120523 quicksign.service plot policy", () => {
	const source = fs.readFileSync(
		require("path").resolve(__dirname, "../quicksign.service.ts"),
		"utf8"
	)

	it("does not force-recreate a valid pre-signed initiate project on first plot", () => {
		expect(source).not.toMatch(/if \(isPreSigned\) needsRecreate = true/)
		expect(source).toContain("do not force-recreate a still-valid initiate project")
	})

	it("clears the ENP token cache only after a pre-signed recreate", () => {
		expect(source).toContain("shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate")
		expect(source).toContain("clearTokenCacheForEmail(enp.email)")
	})
})
