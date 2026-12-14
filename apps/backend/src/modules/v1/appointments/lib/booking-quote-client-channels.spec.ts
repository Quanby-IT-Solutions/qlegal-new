import { resolveClientSelectableQuoteChannels } from "./booking-quote-client-channels"

describe("resolveClientSelectableQuoteChannels", () => {
	it("offers PayMongo + external for a consultation when both are ready", () => {
		expect(
			resolveClientSelectableQuoteChannels({
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				paymongoAvailable: true,
				hasExternalDetails: true,
			})
		).toEqual(["paymongo", "external"])
	})

	it("offers nothing for a remote consultation with no PayMongo and no external details", () => {
		expect(
			resolveClientSelectableQuoteChannels({
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				paymongoAvailable: false,
				hasExternalDetails: false,
			})
		).toEqual([])
	})

	it("offers PayMongo + external + cash for remote notarization when PayMongo is ready", () => {
		expect(
			resolveClientSelectableQuoteChannels({
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				paymongoAvailable: true,
				hasExternalDetails: true,
			})
		).toEqual(["paymongo", "external", "cash"])
	})

	it("offers only cash for REN when the ENP has no external details", () => {
		expect(
			resolveClientSelectableQuoteChannels({
				sessionMode: "remote",
				appointmentPurpose: "notarization",
				paymongoAvailable: false,
				hasExternalDetails: false,
			})
		).toEqual(["cash"])
	})

	it("offers cash for in-person even without external details", () => {
		expect(
			resolveClientSelectableQuoteChannels({
				sessionMode: "in_person",
				appointmentPurpose: "notarization",
				paymongoAvailable: false,
				hasExternalDetails: false,
			})
		).toEqual(["cash"])
	})

	it("does not offer cash for hybrid notarization", () => {
		expect(
			resolveClientSelectableQuoteChannels({
				sessionMode: "hybrid",
				appointmentPurpose: "notarization",
				paymongoAvailable: false,
				hasExternalDetails: true,
			})
		).toEqual(["external"])
	})
})
