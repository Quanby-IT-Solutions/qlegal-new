import {
	billerooInquireRedeem,
	billerooRedeemReference,
	billerooRedeemVouchers,
	billerooVoucherCount,
} from "./billeroo-vouchers"

const request = jest.fn()

jest.mock("./billeroo.client", () => {
	class BillerooHttpError extends Error {
		constructor(
			message: string,
			readonly status: number,
			readonly detail: string
		) {
			super(message)
		}
	}
	return {
		BillerooHttpError,
		billerooRequest: (...args: unknown[]) => request(...args),
	}
})

const { BillerooHttpError } = jest.requireMock("./billeroo.client") as {
	BillerooHttpError: new (m: string, s: number, d: string) => Error
}

beforeEach(() => request.mockReset())

describe("billerooRedeemVouchers", () => {
	const input = { transactionReference: "QLABC", companyCode: "AP2", voucherCount: 3 }

	it("sends the voucher count as a string and parses a successful redeem", async () => {
		request.mockResolvedValue({
			data: {
				statusCode: "OK.00.00",
				statusDescription: "Redeemed Successfully",
				voucherReference: "EDC20250422000001",
				voucherAmount: 80.4,
			},
		})
		await expect(billerooRedeemVouchers(input)).resolves.toEqual({
			ok: true,
			statusCode: "OK.00.00",
			statusDescription: "Redeemed Successfully",
			voucherReferences: ["EDC20250422000001"],
			voucherAmount: 80.4,
		})
		const [path, init] = request.mock.calls[0]
		expect(path).toBe("/voucher/redeem")
		expect(init.method).toBe("PATCH")
		expect(JSON.parse(init.body)).toEqual({
			transactionReference: "QLABC",
			companyCode: "AP2",
			voucherCount: "3",
		})
	})

	it("treats HTTP 200 with ER.00.00 as a failed redeem", async () => {
		request.mockResolvedValue({
			data: { statusCode: "ER.00.00", statusDescription: "Redeem Failed" },
		})
		await expect(billerooRedeemVouchers(input)).resolves.toEqual({
			ok: false,
			statusCode: "ER.00.00",
			statusDescription: "Redeem Failed",
		})
	})

	it("treats 422 (invalid company code) as a failed redeem", async () => {
		request.mockRejectedValue(new BillerooHttpError("x", 422, "companyCode: Invalid company code"))
		await expect(billerooRedeemVouchers(input)).resolves.toMatchObject({
			ok: false,
			statusCode: "HTTP_422",
		})
	})

	it("rethrows transport and auth errors", async () => {
		request.mockRejectedValue(new BillerooHttpError("x", 401, "unauthorized"))
		await expect(billerooRedeemVouchers(input)).rejects.toThrow("x")
	})
})

describe("billerooInquireRedeem", () => {
	it("parses string amounts and array references", async () => {
		request.mockResolvedValue({
			data: {
				statusCode: "OK.00.00",
				statusDescription: "Redeemed Successfully",
				voucherReference: ["100000FA0BJ5"],
				voucherAmount: "60.00",
			},
		})
		await expect(billerooInquireRedeem("QLABC")).resolves.toMatchObject({
			ok: true,
			voucherReferences: ["100000FA0BJ5"],
			voucherAmount: 60,
		})
	})

	it("returns null when Billeroo has no such redemption", async () => {
		request.mockRejectedValue(new BillerooHttpError("x", 404, "not found"))
		await expect(billerooInquireRedeem("QLABC")).resolves.toBeNull()
	})

	it("returns null for Billeroo's HTTP 500 'No redeemed vouchers found' reply", async () => {
		request.mockRejectedValue(
			new BillerooHttpError(
				"x",
				500,
				"No redeemed vouchers found. The reference may be invalid or has no linked vouchers."
			)
		)
		await expect(billerooInquireRedeem("QLABC")).resolves.toBeNull()
	})

	it("still throws other HTTP 500 errors", async () => {
		request.mockRejectedValue(new BillerooHttpError("x", 500, "Internal Server Error"))
		await expect(billerooInquireRedeem("QLABC")).rejects.toBeInstanceOf(BillerooHttpError)
	})
})

describe("billerooVoucherCount", () => {
	it("reads available vouchers for the company", async () => {
		request.mockResolvedValue({
			data: { cancelled: 100, available: 10, redeemed: 5, total: 115 },
		})
		await expect(billerooVoucherCount("HP1")).resolves.toEqual({
			available: 10,
			redeemed: 5,
			cancelled: 100,
			total: 115,
		})
		expect(request.mock.calls[0][0]).toBe("/voucher/count?companyCode=HP1")
	})
})

describe("billerooRedeemReference", () => {
	it("is deterministic, alphanumeric and distinct per charge", () => {
		const a = billerooRedeemReference("apt-1", "session_charge")
		expect(a).toBe(billerooRedeemReference("apt-1", "session_charge"))
		expect(a).toMatch(/^QL[0-9A-F]{26}$/)
		expect(a).not.toBe(billerooRedeemReference("apt-1", "consultation_charge"))
	})
})
