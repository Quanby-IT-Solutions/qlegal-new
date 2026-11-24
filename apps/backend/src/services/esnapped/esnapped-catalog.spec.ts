import { createEsnappedCustomer, updateEsnappedCustomer } from "./esnapped-customers"
import { EsnappedApiError } from "./esnapped-errors"
import {
	cancelEsnappedInvoice,
	getEsnappedInvoice,
	markEsnappedInvoicePaid,
} from "./esnapped-invoices"
import {
	createEsnappedProduct,
	getEsnappedProduct,
	listEsnappedProducts,
	patchEsnappedProduct,
	updateEsnappedProduct,
} from "./esnapped-products"
import { esnappedRequestDetailed, resetEsnappedTokenCacheForTests } from "./esnapped.client"

jest.mock("@/config/env.config", () => ({
	env: {
		ESNAPPED_ENABLED: "true",
		ESNAPPED_API_URL: "https://test-api.e-snapped.com/",
	},
}))

const CREDS = {
	accountId: "acct-1",
	username: "merchant@example.com",
	password: "pw",
	hmacSecret: "secret",
}

function jsonResponse(status: number, body: unknown, contentType = "application/json"): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": contentType },
	})
}

describe("e-Snapped product, customer, and invoice commands", () => {
	const fetchMock = jest.fn()

	beforeEach(() => {
		resetEsnappedTokenCacheForTests()
		fetchMock.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
		fetchMock.mockResolvedValueOnce(
			jsonResponse(200, {
				access_token: "tok",
				expires_in: 900,
				scope: "invoice:read invoice:write",
			})
		)
	})

	it("creates, lists, gets, replaces, and patches a product", async () => {
		const product = {
			id: "prd-1",
			name: "Service Fee",
			referenceId: "SVC-001",
			amount: 1500,
			category: "Services",
		}
		fetchMock
			.mockResolvedValueOnce(jsonResponse(201, product))
			.mockResolvedValueOnce(jsonResponse(200, { data: [product], hasNext: false }))
			.mockResolvedValueOnce(jsonResponse(200, product))
			.mockResolvedValueOnce(jsonResponse(200, { ...product, amount: 2000 }))
			.mockResolvedValueOnce(jsonResponse(200, { ...product, amount: 1750 }))

		await expect(createEsnappedProduct(CREDS, product)).resolves.toMatchObject({ id: "prd-1" })
		await expect(listEsnappedProducts(CREDS, { page: 0, size: 20 })).resolves.toMatchObject({
			data: [expect.objectContaining({ id: "prd-1" })],
		})
		await expect(getEsnappedProduct(CREDS, "prd-1")).resolves.toMatchObject({ name: "Service Fee" })
		await expect(
			updateEsnappedProduct(CREDS, "prd-1", { ...product, amount: 2000 })
		).resolves.toMatchObject({ amount: 2000 })
		await expect(patchEsnappedProduct(CREDS, "prd-1", { amount: 1750 })).resolves.toMatchObject({
			amount: 1750,
			name: "Service Fee",
		})

		expect(fetchMock.mock.calls[1]![1].method).toBe("POST")
		expect(fetchMock.mock.calls[2]![1].method).toBe("GET")
		expect(String(fetchMock.mock.calls[2]![0])).toBe(
			"https://test-api.e-snapped.com/api/v1/products?page=0&size=20"
		)
		expect(fetchMock.mock.calls[3]![1].method).toBe("GET")
		expect(fetchMock.mock.calls[4]![1].method).toBe("PUT")
		expect(fetchMock.mock.calls[5]![1].method).toBe("PATCH")
	})

	it("returns the HTTP status from a signed request", async () => {
		fetchMock.mockResolvedValueOnce(
			jsonResponse(201, { id: "prd-1", name: "Service Fee", amount: 1500 })
		)
		const created = await esnappedRequestDetailed(CREDS, "POST", "/api/v1/products", {
			body: { name: "Service Fee", amount: 1500 },
		})
		expect(created.status).toBe(201)
	})

	it("creates and replaces a customer", async () => {
		const customer = {
			id: "cus-1",
			type: "B2C" as const,
			firstName: "Juan",
			lastName: "Dela Cruz",
			email: "juan@example.com",
			billing: { address1: "123 Rizal Avenue", address2: "Manila", countryCode: "PH" },
		}
		fetchMock
			.mockResolvedValueOnce(jsonResponse(201, customer))
			.mockResolvedValueOnce(jsonResponse(200, { ...customer, lastName: "Reyes" }))

		await expect(createEsnappedCustomer(CREDS, customer)).resolves.toMatchObject({ id: "cus-1" })
		await expect(
			updateEsnappedCustomer(CREDS, "cus-1", { ...customer, lastName: "Reyes" })
		).resolves.toMatchObject({ lastName: "Reyes" })
		expect(fetchMock.mock.calls[2]![1].method).toBe("PUT")
		expect(String(fetchMock.mock.calls[2]![0])).toBe(
			"https://test-api.e-snapped.com/api/v1/customers/cus-1"
		)
	})

	it("gets, cancels, and marks an invoice paid", async () => {
		fetchMock
			.mockResolvedValueOnce(
				jsonResponse(200, {
					id: "inv-1",
					referenceNo: "INV-1",
					status: "GENERATED",
					totalAmountDue: 100,
					dueDate: "2026-12-31",
					currency: "PHP",
				})
			)
			.mockResolvedValueOnce(
				jsonResponse(200, { id: "inv-1", referenceNo: "INV-1", status: "CANCELLED" })
			)
			.mockResolvedValueOnce(
				jsonResponse(200, { id: "inv-1", referenceNo: "INV-1", status: "PAID" })
			)

		await expect(getEsnappedInvoice(CREDS, "inv-1")).resolves.toMatchObject({ status: "GENERATED" })
		await expect(
			cancelEsnappedInvoice(CREDS, "inv-1", { reason: "ORDER_CANCELED" })
		).resolves.toMatchObject({ status: "CANCELLED" })
		await expect(
			markEsnappedInvoicePaid(CREDS, "inv-1", {
				paymentMethod: "BANK_TRANSFER",
				paymentDate: "2026-10-16",
			})
		).resolves.toMatchObject({ status: "PAID" })

		expect(fetchMock.mock.calls[2]![1].method).toBe("PATCH")
		expect(String(fetchMock.mock.calls[2]![0])).toContain("/api/v1/invoices/inv-1/cancel")
		expect(String(fetchMock.mock.calls[3]![0])).toContain("/api/v1/invoices/inv-1/paid")
		const paidCall = fetchMock.mock.calls[3]![1] as { body: string }
		expect(JSON.parse(paidCall.body)).toEqual({
			paymentDate: "2026-10-16",
			paymentMethod: "BANK_TRANSFER",
		})
	})

	it("keeps the RFC 9457 content type and problem body on a validation error", async () => {
		fetchMock.mockResolvedValueOnce(
			jsonResponse(
				400,
				{
					type: "https://api.e-snapped.com/problems/validation-error",
					title: "Validation Failed",
					status: 400,
					detail: "One or more validation errors occurred.",
					code: "VALIDATION_ERROR",
				},
				"application/problem+json"
			)
		)

		const err = (await createEsnappedProduct(CREDS, {
			name: "",
			amount: 0,
		}).catch((e: unknown) => e)) as EsnappedApiError
		expect(err).toBeInstanceOf(EsnappedApiError)
		expect(err.status).toBe(400)
		expect(err.contentType).toContain("application/problem+json")
		expect(err.problem).toMatchObject({
			title: "Validation Failed",
			detail: "One or more validation errors occurred.",
			status: 400,
		})
	})
})
