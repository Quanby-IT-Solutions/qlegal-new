import { signTlpeJwt } from "./tlpe-jwt"
import { parseTlpeNotifyBody } from "./tlpe-notify"
import { TLPE_STATUS_SUCCEEDED } from "./tlpe-status"

describe("parseTlpeNotifyBody", () => {
	const secret = "test-tlpe-secret"

	it("parses flat JWT notify body when payment succeeded", () => {
		const token = signTlpeJwt(
			{
				transaction_id: "intent-abc",
				status_code: TLPE_STATUS_SUCCEEDED,
				reference: "intent-abc",
			},
			secret
		)
		const parsed = parseTlpeNotifyBody(token, secret)
		expect(parsed).not.toBeNull()
		expect(parsed?.transactionId).toBe("intent-abc")
		expect(parsed?.referenceNumber).toBe("intent-abc")
		expect(parsed?.paid).toBe(true)
	})

	it("parses nested TLPE notify JWT (official webhook shape)", () => {
		const token = signTlpeJwt(
			{
				iss: "TLPE",
				data: {
					transaction_id: "TRX-10001",
					payment: { merchant_reference_id: "intent-abc" },
					result: { statusCode: TLPE_STATUS_SUCCEEDED, message: "Payment successful" },
				},
			},
			secret
		)
		const parsed = parseTlpeNotifyBody(token, secret)
		expect(parsed?.transactionId).toBe("TRX-10001")
		expect(parsed?.referenceNumber).toBe("intent-abc")
		expect(parsed?.paid).toBe(true)
	})

	it("parses JSON wrapper with payload JWT", () => {
		const token = signTlpeJwt(
			{
				transaction_id: "txn-2",
				status_code: "ERR.01.00",
			},
			secret
		)
		const parsed = parseTlpeNotifyBody(JSON.stringify({ payload: token }), secret)
		expect(parsed?.paid).toBe(false)
		expect(parsed?.transactionId).toBe("txn-2")
	})

	it("returns null for invalid token", () => {
		expect(parseTlpeNotifyBody("not-a-jwt", secret)).toBeNull()
	})
})
