import {
	formatExtensionBlockDurationPhrase,
	formatExtensionBlockShortLabel,
	resolveMeetingTimeExtensionPolicy,
} from "./meeting-time-extension"
import { REN_MEETING_BLOCK_MS, REN_MEETING_EXTENSION_PHP } from "./ren-meeting-extension"

describe("resolveMeetingTimeExtensionPolicy", () => {
	it("uses REN economics for free consultations (₱50 / 1 Qredit / +30 min)", () => {
		expect(
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: "consultation",
				durationMinutes: 30,
				sessionFeePhp: 0,
				isInPhilippines: false,
				timeMultiplier: 0.5,
			})
		).toEqual({
			blockMinutes: 30,
			blockMs: REN_MEETING_BLOCK_MS,
			extensionPhp: REN_MEETING_EXTENSION_PHP,
			tokens: 1,
			isConsultation: true,
		})
	})

	it("still applies OFW time multiplier on paid overseas consultation extensions", () => {
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			sessionFeePhp: 50,
			isInPhilippines: false,
			timeMultiplier: 0.5,
		})
		expect(policy.tokens).toBe(2.5)
		expect(policy.extensionPhp).toBe(50)
	})

	it("keeps REN at +30 min / ₱50 / 1 Qredit when the quote fee is positive", () => {
		expect(
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: "notarization",
				durationMinutes: 120,
				sessionFeePhp: 500,
			})
		).toEqual({
			blockMinutes: 30,
			blockMs: REN_MEETING_BLOCK_MS,
			extensionPhp: REN_MEETING_EXTENSION_PHP,
			tokens: 1,
			isConsultation: false,
		})
	})

	it("keeps REN client fee at ₱0 when the quote is free", () => {
		expect(
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: "notarization",
				durationMinutes: 30,
				sessionFeePhp: 0,
			}).extensionPhp
		).toBe(0)
	})

	it("uses the quoted consultation duration and full fee", () => {
		expect(
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: "consultation",
				durationMinutes: 60,
				sessionFeePhp: 100,
			})
		).toEqual({
			blockMinutes: 60,
			blockMs: 60 * 60_000,
			extensionPhp: 100,
			tokens: 2,
			isConsultation: true,
		})
	})

	it("charges proportional Qredits for a 90-minute consultation block", () => {
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: "consultation",
			durationMinutes: 90,
			sessionFeePhp: 150,
		})
		expect(policy.blockMinutes).toBe(90)
		expect(policy.extensionPhp).toBe(150)
		expect(policy.tokens).toBe(3)
	})

	it("charges overseas consultation extensions at 5 Qredits per 30 minutes", () => {
		expect(
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: "consultation",
				durationMinutes: 90,
				sessionFeePhp: 150,
				isInPhilippines: false,
			}).tokens
		).toBe(15)
		expect(
			resolveMeetingTimeExtensionPolicy({
				appointmentPurpose: "consultation",
				durationMinutes: 30,
				sessionFeePhp: 50,
				isInPhilippines: false,
			}).tokens
		).toBe(5)
	})

	it("defaults consultation duration to 30 minutes when missing", () => {
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: "consultation",
			durationMinutes: null,
			sessionFeePhp: 50,
		})
		expect(policy.blockMinutes).toBe(30)
		expect(policy.tokens).toBe(1)
		expect(policy.extensionPhp).toBe(50)
	})

	it("charges free consultation extensions at ₱50 / 1 Qredit regardless of quoted duration", () => {
		const policy = resolveMeetingTimeExtensionPolicy({
			appointmentPurpose: "consultation",
			durationMinutes: 60,
			sessionFeePhp: 0,
		})
		expect(policy.blockMinutes).toBe(30)
		expect(policy.extensionPhp).toBe(REN_MEETING_EXTENSION_PHP)
		expect(policy.tokens).toBe(1)
	})
})

describe("extension duration labels", () => {
	it("formats short CTA labels", () => {
		expect(formatExtensionBlockShortLabel(30)).toBe("30 min")
		expect(formatExtensionBlockShortLabel(60)).toBe("1 hour")
		expect(formatExtensionBlockShortLabel(90)).toBe("1 hour 30 min")
	})

	it("formats dialog duration phrases", () => {
		expect(formatExtensionBlockDurationPhrase(30)).toBe("30 minutes")
		expect(formatExtensionBlockDurationPhrase(60)).toBe("1 hour")
		expect(formatExtensionBlockDurationPhrase(90)).toBe("1 hour 30 minutes")
	})
})
