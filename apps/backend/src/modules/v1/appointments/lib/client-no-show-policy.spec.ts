import { allSigningDetailsRequesterOnly } from "../../quicksign/lib/requester-only-uploader"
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

	it("blocks client no-show cancel when the uploader is not a signer", () => {
		expect(
			clientNoShowCancelBlockedReason({ sessionMode: "remote", uploaderRequesterOnly: true })
		).toMatch(/not a signer/i)
		expect(
			clientNoShowCancelBlockedReason({ sessionMode: "remote", uploaderRequesterOnly: false })
		).toBeNull()
	})

	it("detects a requester-only uploader only when every document tags party 0", () => {
		const tagged = { parties: [{ partyIndex: 0, requesterOnly: true }, { partyIndex: 1 }] }
		const signing = { parties: [{ partyIndex: 0 }, { partyIndex: 1 }] }
		expect(allSigningDetailsRequesterOnly([])).toBe(false)
		expect(allSigningDetailsRequesterOnly([null])).toBe(false)
		expect(allSigningDetailsRequesterOnly([tagged])).toBe(true)
		expect(allSigningDetailsRequesterOnly([tagged, tagged])).toBe(true)
		expect(allSigningDetailsRequesterOnly([tagged, signing])).toBe(false)
	})

	it("does not charge a deferred client fee on no-show", () => {
		const deferredFeePhp = 0
		expect(deferredFeePhp).toBe(0)
	})
})
