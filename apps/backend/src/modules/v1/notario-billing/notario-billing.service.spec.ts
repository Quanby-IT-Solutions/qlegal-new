import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { NotarioBillingService } from "./notario-billing.service"

const selectLimit = jest.fn()
const updateWhere = jest.fn().mockResolvedValue(undefined)

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({ from: () => ({ where: () => ({ limit: selectLimit }) }) }),
		update: () => ({ set: () => ({ where: updateWhere }) }),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		NOTARIO_BILLING_API_BASE_URL: "https://billing.test/api/v1",
		NOTARIO_BILLING_API_KEY: "test-key",
	},
	publicAppUrl: () => "https://app.test",
}))

jest.mock("@/modules/v1/events/events.service", () => ({ EventsService: class {} }))

const invoice = {
	invoiceNumber: "NPH-202610-AAA",
	enpUserId: "enp-owner",
	totalPhp: 1120,
	currency: "PHP",
	paymentReportedAt: null,
}

const contextFor = (userId: string) => ({ userId }) as QlegalSessionContext

describe("NotarioBillingService.reportPaymentToBilling", () => {
	const service = new NotarioBillingService({} as never, {} as never)
	const fetchMock = jest.fn()

	beforeEach(() => {
		jest.clearAllMocks()
		global.fetch = fetchMock
		fetchMock.mockResolvedValue({ ok: true })
		selectLimit.mockResolvedValue([invoice])
	})

	it("refuses an invoice owned by another ENP without telling billing", async () => {
		await expect(
			service.reportPaymentToBilling(contextFor("enp-other"), invoice.invoiceNumber)
		).rejects.toMatchObject({ code: "NOT_FOUND" })
		expect(fetchMock).not.toHaveBeenCalled()
		expect(updateWhere).not.toHaveBeenCalled()
	})

	it("refuses a caller with no user id", async () => {
		await expect(service.reportPaymentToBilling(null, invoice.invoiceNumber)).rejects.toMatchObject(
			{ code: "UNAUTHORIZED" }
		)
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("reports the owner's own invoice to billing and marks it paid", async () => {
		await service.reportPaymentToBilling(contextFor("enp-owner"), invoice.invoiceNumber)
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(fetchMock.mock.calls[0][0]).toBe("https://billing.test/api/v1/payments")
		expect(updateWhere).toHaveBeenCalledTimes(1)
	})

	it("does not report an invoice twice", async () => {
		selectLimit.mockResolvedValue([{ ...invoice, paymentReportedAt: new Date() }])
		await service.reportPaymentToBilling(contextFor("enp-owner"), invoice.invoiceNumber)
		expect(fetchMock).not.toHaveBeenCalled()
	})
})
