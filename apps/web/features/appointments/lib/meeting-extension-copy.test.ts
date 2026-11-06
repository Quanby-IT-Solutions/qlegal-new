import {
	formatExtensionBlockDurationPhrase,
	formatExtensionBlockShortLabel,
	resolveExtensionDisplayUnit,
} from "./meeting-extension-copy"

describe("meeting-extension-copy", () => {
	it("formats short and long duration labels", () => {
		expect(formatExtensionBlockShortLabel(30)).toBe("30 min")
		expect(formatExtensionBlockShortLabel(60)).toBe("1 hour")
		expect(formatExtensionBlockDurationPhrase(60)).toBe("1 hour")
		expect(formatExtensionBlockDurationPhrase(90)).toBe("1 hour 30 minutes")
	})

	it("defaults REN to 30 min / ₱50", () => {
		expect(resolveExtensionDisplayUnit({})).toMatchObject({
			blockMinutes: 30,
			feePhp: 50,
			shortLabel: "30 min",
		})
	})

	it("uses consultation quote duration and fee from payment status", () => {
		expect(
			resolveExtensionDisplayUnit({
				extensionBlockMinutes: 60,
				extensionFeePerBlockPhp: 100,
				isConsultation: true,
			})
		).toMatchObject({
			blockMinutes: 60,
			feePhp: 100,
			shortLabel: "1 hour",
			feeLabel: "₱100",
		})
	})

	it("falls back to appointment duration for consultation when status omits block minutes", () => {
		expect(
			resolveExtensionDisplayUnit({
				durationMinutes: 90,
				isConsultation: true,
				extensionFeePerBlockPhp: 150,
			})
		).toMatchObject({
			blockMinutes: 90,
			feePhp: 150,
			shortLabel: "1 hour 30 min",
		})
	})
})
