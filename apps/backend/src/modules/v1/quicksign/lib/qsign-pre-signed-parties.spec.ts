jest.mock("@/common/database/database.client", () => ({ db: {} }))

import { shouldIncludeBookingClientAsQsignPreSigned } from "./qsign-pre-signed-parties"

describe("shouldIncludeBookingClientAsQsignPreSigned", () => {
	it("excludes a requester-only uploader even when status is null under pre_signed mode", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, requesterOnly: true, signingStatus: null },
				{ partyIndex: 1, role: "client", signingStatus: "pre_signed" },
			],
		}
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({
				bookingParty: details.parties[0],
				details,
			})
		).toBe(false)
	})

	it("includes a booking client who is explicitly pre_signed", () => {
		const details = {
			mode: "pre_signed",
			parties: [{ partyIndex: 0, signingStatus: "pre_signed" }],
		}
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({
				bookingParty: details.parties[0],
				details,
			})
		).toBe(true)
	})

	it("excludes a booking client marked Unsigned (to_sign)", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, signingStatus: "to_sign" },
				{ partyIndex: 1, role: "witness", signingStatus: "pre_signed" },
			],
		}
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({
				bookingParty: details.parties[0],
				details,
			})
		).toBe(false)
	})

	it("does not treat a null status as pre-signed when another party is already pre_signed", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, signingStatus: null },
				{ partyIndex: 1, role: "client", signingStatus: "pre_signed" },
			],
		}
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({
				bookingParty: details.parties[0],
				details,
			})
		).toBe(false)
	})

	it("includes the booking client on a stale all-unsigned pre_signed flip", () => {
		const details = {
			mode: "pre_signed",
			parties: [
				{ partyIndex: 0, signingStatus: null },
				{ partyIndex: 1, role: "witness", signingStatus: "to_sign" },
			],
		}
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({
				bookingParty: details.parties[0],
				details,
			})
		).toBe(true)
	})

	it("includes the booking client when the pre-signed file has no party list", () => {
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({ bookingParty: undefined, details: null })
		).toBe(true)
		expect(
			shouldIncludeBookingClientAsQsignPreSigned({
				bookingParty: undefined,
				details: { mode: "pre_signed", parties: [] },
			})
		).toBe(true)
	})
})
