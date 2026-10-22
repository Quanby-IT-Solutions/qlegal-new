import { describe, expect, it } from "vitest"

import {
	NOTARIAL_SEAL_FONT_PX,
	NOTARIAL_SEAL_HEIGHT,
	NOTARIAL_SEAL_WIDTH,
	buildEnpVerificationUrl,
	formatNotarialSealDisplayName,
	notarialSealNameFromProfile,
	notarialSealCaptionLines,
	notarialSealFileSlug,
} from "./notarial-seal"

describe("notarial seal copy", () => {
	it("strips the attorney prefix and title-cases the letterhead name", () => {
		expect(formatNotarialSealDisplayName("Atty. CHRISTIAN montesor")).toBe("Christian Montesor")
	})

	it("prints the profile full name, including a suffix stored beside it", () => {
		expect(
			notarialSealNameFromProfile({
				name: "Daryl Dominic Feliciano Canoza",
				firstName: "Daryl",
				lastName: "Canoza",
			})
		).toBe("Daryl Dominic Feliciano Canoza")
		expect(
			notarialSealNameFromProfile({
				name: "Dominador Custodio Mauhay",
				firstName: "Dominador",
				lastName: "Mauhay",
				nameSuffix: "III",
			})
		).toBe("Dominador Custodio Mauhay III")
	})

	it("keeps a generational suffix in roman numerals at the end of the name", () => {
		expect(formatNotarialSealDisplayName("DOMINADOR III MAUHAY")).toBe("Dominador Mauhay III")
		expect(formatNotarialSealDisplayName("Dominador Mauhay III")).toBe("Dominador Mauhay III")
	})

	it("is 3 by 1.5 inches at 300 DPI with 12-point type", () => {
		expect(NOTARIAL_SEAL_WIDTH).toBe(3 * 300)
		expect(NOTARIAL_SEAL_HEIGHT).toBe(1.5 * 300)
		expect(NOTARIAL_SEAL_FONT_PX).toBe(50)
	})

	it("prints the three letterhead lines under the name", () => {
		expect(notarialSealCaptionLines("1")).toEqual([
			"Roll No. 1",
			"Electronic Notary Public",
			"Republic of the Philippines",
		])
	})

	it("points the QR code at that ENP's verification page", () => {
		expect(buildEnpVerificationUrl("https://qlegal.example.com/", "usr_enp_001")).toBe(
			"https://qlegal.example.com/verify/enp/usr_enp_001"
		)
		expect(notarialSealFileSlug("Christian Montesor")).toBe("christian-montesor")
	})
})
