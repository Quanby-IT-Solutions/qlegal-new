import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	ENP_CANNOT_NOTARIZE_SERVER_MESSAGE,
	isEnpCannotNotarizeMessage,
	NOTARIZATION_WITHDRAWN_MESSAGE,
	notarizationRefusalMessage,
	readNotarizationAvailability,
} from "./notarization-availability"

const getProfile = vi.hoisted(() => vi.fn())
vi.mock("@/services/orpc/client", () => ({
	orpcClient: { publicProfile: { get: getProfile } },
}))

describe("notarization availability (T-007 §9)", () => {
	beforeEach(() => {
		getProfile.mockReset()
	})

	it("matches the backend refusal exactly (ENP_CANNOT_NOTARIZE_MESSAGE in assert-enp-can-notarize.ts)", () => {
		expect(ENP_CANNOT_NOTARIZE_SERVER_MESSAGE).toBe(
			"This professional offers consultations only and can't be booked for notarization. Choose an ENP, or book a consultation instead."
		)
		expect(isEnpCannotNotarizeMessage(` ${ENP_CANNOT_NOTARIZE_SERVER_MESSAGE} `)).toBe(true)
		expect(isEnpCannotNotarizeMessage("Upload failed")).toBe(false)
		expect(isEnpCannotNotarizeMessage(null)).toBe(false)
	})

	it("shows the §9 wording for that refusal and leaves other messages alone", () => {
		expect(notarizationRefusalMessage(ENP_CANNOT_NOTARIZE_SERVER_MESSAGE)).toBe(
			NOTARIZATION_WITHDRAWN_MESSAGE
		)
		expect(notarizationRefusalMessage("File too large")).toBe("File too large")
	})

	it.each([
		[{ offers: { notarization: true, consultation: true } }, "offered"],
		[{ offers: { notarization: false, consultation: true } }, "withdrawn"],
		[{}, "unknown"],
	])("reads %j as %s", async (profile, expected) => {
		getProfile.mockResolvedValue(profile)
		await expect(readNotarizationAvailability("enp_1")).resolves.toBe(expected)
		expect(getProfile).toHaveBeenCalledWith({ id: "enp_1" })
	})

	it("is unknown (never withdrawn) when the profile can't be read, e.g. a firm ENP with no page", async () => {
		getProfile.mockImplementation(async () => {
			throw Object.assign(new Error("not found"), { code: "NOT_FOUND" })
		})
		await expect(readNotarizationAvailability("enp_1")).resolves.toBe("unknown")
	})
})
