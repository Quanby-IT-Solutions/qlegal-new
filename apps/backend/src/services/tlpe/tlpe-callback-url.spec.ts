import { tlpeEnbAccessPaymentCallbackUrl, tlpeMeetingPaymentCallbackUrl } from "./tlpe-callback-url"

jest.mock("@/config/env.config", () => ({
	tlpePaymentReturnBaseUrl: () => "http://localhost:3001",
}))

describe("tlpe callback URLs", () => {
	it("builds ENB access return URL with request id", () => {
		expect(tlpeEnbAccessPaymentCallbackUrl("req-1")).toBe(
			"http://localhost:3001/enb-access?payment=return&requestId=req-1"
		)
	})

	it("builds meeting return URL with appointment id", () => {
		expect(tlpeMeetingPaymentCallbackUrl("apt-1")).toBe(
			"http://localhost:3001/appointments/apt-1/meeting?payment=return"
		)
	})
})
