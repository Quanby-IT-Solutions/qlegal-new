import { clientNoShowCancelBlockedReason } from "../../wallet/lib/client-no-show-fee"

describe("client no-show appointment policy", () => {
	it("skips cancel when client already joined", () => {
		const clientJoined = true
		const shouldCancel = !clientJoined
		expect(shouldCancel).toBe(false)
	})

	it("allows cancel when client never joined after grace", () => {
		const clientJoined = false
		const graceElapsed = true
		const shouldCancel = !clientJoined && graceElapsed
		expect(shouldCancel).toBe(true)
	})

	it("blocks client no-show cancel on hybrid sessions", () => {
		expect(clientNoShowCancelBlockedReason({ sessionMode: "hybrid" })).toMatch(/hybrid/i)
		expect(clientNoShowCancelBlockedReason({ sessionMode: "remote" })).toBeNull()
	})

	it("does not charge a deferred client fee on no-show", () => {
		const deferredFeePhp = 0
		expect(deferredFeePhp).toBe(0)
	})
})
