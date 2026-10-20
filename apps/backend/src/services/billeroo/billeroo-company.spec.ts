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

	it("creates or updates a company with PUT only", async () => {
		request.mockResolvedValueOnce(ok)

		await billerooUpsertCompanies([company])

		expect(request).toHaveBeenCalledTimes(1)
		expect(request.mock.calls[0][0]).toBe("/voucher/company")
		expect(request.mock.calls[0][1]).toMatchObject({
			method: "PUT",
			body: JSON.stringify({ data: [company] }),
		})
	})

	it("keeps a 422 from PUT and does not send a second request", async () => {
		request.mockRejectedValueOnce(
			new BillerooHttpError(
				"Billeroo PUT /voucher/company failed (422): invalid status : Company code does not exist",
				422,
				"invalid status : Company code does not exist"
			)
		)

		await expect(billerooUpsertCompanies([company])).rejects.toMatchObject({
			status: 422,
			message: expect.stringContaining("Company code does not exist"),
		})
		expect(request).toHaveBeenCalledTimes(1)
		expect(request.mock.calls[0][1]).toMatchObject({ method: "PUT" })
	})

	it("does not send a second request for other errors", async () => {
		request.mockRejectedValueOnce(
			new BillerooHttpError("Billeroo PUT /voucher/company failed (401)", 401, "Unauthorized")
		)

		await expect(billerooUpsertCompanies([company])).rejects.toThrow("401")
		expect(request).toHaveBeenCalledTimes(1)
	})
})
