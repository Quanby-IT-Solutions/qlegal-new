import { billerooUpsertCompanies } from "./billeroo-company"
import { BillerooHttpError } from "./billeroo.client"

const request = jest.fn()

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("./billeroo.client", () => {
	const actual = jest.requireActual("./billeroo.client")
	return {
		...actual,
		billerooRequest: (...args: unknown[]) => request(...args),
	}
})

const company = { code: "E1X", email: "enp@example.com", name: "Ana Cruz", status: 1 }
const ok = { status: 200, message: "OK", data: "Companies updated successfully" }

describe("billerooUpsertCompanies", () => {
	beforeEach(() => request.mockReset())

	it("updates an existing company with PUT only", async () => {
		request.mockResolvedValueOnce(ok)

		await billerooUpsertCompanies([company])

		expect(request).toHaveBeenCalledTimes(1)
		expect(request.mock.calls[0][1]).toMatchObject({ method: "PUT" })
	})

	it("registers the company with POST when Billeroo does not know the code", async () => {
		request
			.mockRejectedValueOnce(
				new BillerooHttpError(
					"Billeroo PUT /voucher/company failed (422): invalid status : Company code does not exist",
					422,
					"invalid status : Company code does not exist"
				)
			)
			.mockResolvedValueOnce(ok)

		await billerooUpsertCompanies([company])

		expect(request).toHaveBeenCalledTimes(2)
		expect(request.mock.calls[1][0]).toBe("/voucher/company")
		expect(request.mock.calls[1][1]).toMatchObject({
			method: "POST",
			body: JSON.stringify({ data: [company] }),
		})
	})

	it("keeps the original PUT error when the POST fallback is rejected", async () => {
		request
			.mockRejectedValueOnce(
				new BillerooHttpError(
					"Billeroo PUT /voucher/company failed (422): invalid status : Company code does not exist",
					422,
					"invalid status : Company code does not exist"
				)
			)
			.mockRejectedValueOnce(
				new BillerooHttpError(
					"Billeroo POST /voucher/company failed (405)",
					405,
					"Method Not Allowed"
				)
			)

		await expect(billerooUpsertCompanies([company])).rejects.toMatchObject({
			status: 422,
			message: expect.stringContaining("Company code does not exist"),
		})
	})

	it("does not fall back to POST for other errors", async () => {
		request.mockRejectedValueOnce(
			new BillerooHttpError("Billeroo PUT /voucher/company failed (401)", 401, "Unauthorized")
		)

		await expect(billerooUpsertCompanies([company])).rejects.toThrow("401")
		expect(request).toHaveBeenCalledTimes(1)
	})
})
