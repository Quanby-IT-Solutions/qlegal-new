import {
	isTlpePaymentSucceeded,
	isTlpePaymentTerminalFailure,
	isTlpePaymentWaiting,
} from "./tlpe-status"

describe("tlpe-status helpers", () => {
	it("detects success and waiting codes", () => {
		expect(isTlpePaymentSucceeded("OK.00.00")).toBe(true)
		expect(isTlpePaymentWaiting("OK.01.00")).toBe(true)
		expect(isTlpePaymentWaiting("OK.00.10")).toBe(true)
		expect(isTlpePaymentWaiting("ER.00.00")).toBe(false)
	})

	it("treats provider rejects as terminal failures", () => {
		expect(isTlpePaymentTerminalFailure("ER.00.00", "REJECTED DUE TO TIMEOUT")).toBe(true)
		expect(isTlpePaymentTerminalFailure("ER.12.34", "")).toBe(true)
		expect(isTlpePaymentTerminalFailure("OK.01.00", "")).toBe(false)
		expect(isTlpePaymentTerminalFailure("", "something REJECTED DUE TO TIMEOUT elsewhere")).toBe(
			true
		)
	})
})
