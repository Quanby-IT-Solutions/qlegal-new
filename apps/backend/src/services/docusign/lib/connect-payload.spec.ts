import { isActionableDocusignEvent, parseDocusignConnectDelivery } from "./connect-payload"

describe("parseDocusignConnectDelivery", () => {
	it("reads the modern JSON shape", () => {
		expect(
			parseDocusignConnectDelivery({
				event: "recipient-completed",
				data: { envelopeId: "9c3b2b1f-8432-8d34-8017-15abc591029a" },
			})
		).toEqual({ envelopeId: "9c3b2b1f-8432-8d34-8017-15abc591029a", event: "recipient-completed" })
	})

	it("reads the older envelopeStatus shape, so either account config works", () => {
		expect(
			parseDocusignConnectDelivery({ envelopeStatus: { envelopeId: "abc", status: "Completed" } })
		).toEqual({ envelopeId: "abc", event: "completed" })
	})

	it("lower-cases the event so comparisons are stable", () => {
		expect(parseDocusignConnectDelivery({ event: "Envelope-Completed", data: { envelopeId: "a" } }))
			.toEqual({ envelopeId: "a", event: "envelope-completed" })
	})

	it("returns null when there is no envelope to act on", () => {
		expect(parseDocusignConnectDelivery({ event: "recipient-completed" })).toBeNull()
		expect(parseDocusignConnectDelivery({})).toBeNull()
		expect(parseDocusignConnectDelivery(null)).toBeNull()
		expect(parseDocusignConnectDelivery("nope")).toBeNull()
	})

	it("ignores a blank envelope id rather than treating it as present", () => {
		expect(parseDocusignConnectDelivery({ data: { envelopeId: "   " } })).toBeNull()
	})
})

describe("isActionableDocusignEvent", () => {
	it.each([
		"recipient-completed",
		"recipient-declined",
		"envelope-completed",
		"envelope-voided",
	])("acts on %s", e => expect(isActionableDocusignEvent(e)).toBe(true))

	it("ignores events we did not subscribe to, without erroring", () => {
		expect(isActionableDocusignEvent("envelope-sent")).toBe(false)
		expect(isActionableDocusignEvent("recipient-delivered")).toBe(false)
	})

	it("acts when no event is named — one extra read is cheaper than a missed signature", () => {
		expect(isActionableDocusignEvent(null)).toBe(true)
	})
})
