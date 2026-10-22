import { db } from "@/common/database/database.client"

import { RegistryService } from "./registry.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test" },
	publicAppUrl: () => "https://app.test",
	privacyPolicyUrl: () => "https://app.test/privacy-policy",
	termsUrl: () => "https://app.test/terms-of-use",
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_t, prop) => String(prop) })
	return new Proxy({}, { get: () => table })
})

const mockDb = db as unknown as { select: jest.Mock }

/** db.select().from().where().limit() -> rows (appointment lookup) */
function mockLimitChain(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

/** db.select().from().where() -> rows (recipient emails) */
function mockWhereChain(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

function actRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "act-1",
		enpUserId: "enp-1",
		appointmentId: "appt-1",
		title: "Deed of Absolute Sale",
		voidRequestedByUserId: null,
		updatedAt: new Date("2026-10-21T02:00:00.000Z"),
		...overrides,
	} as never
}

describe("document voided notifications", () => {
	const sendTransactional = jest.fn()
	// `email` is the 11th constructor arg (@Inject(EMAIL_ADAPTER)).
	const service = new (RegistryService as unknown as new (...args: unknown[]) => RegistryService)(
		...Array.from({ length: 10 }, () => ({})),
		{ sendTransactional }
	)

	const notify = (service as any).notifyDocumentVoided.bind(service)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("emails the notary and the appointment client", async () => {
		mockLimitChain([{ clientUserId: "client-1" }])
		mockWhereChain([{ email: "enp@quanbyit.com" }, { email: "client@outlook.com" }])

		await notify(actRow(), "Incorrect party details")

		expect(sendTransactional).toHaveBeenCalledTimes(2)
		expect(sendTransactional.mock.calls.every(c => c[1] === "document_voided")).toBe(true)
		const vars = sendTransactional.mock.calls[0][2] as Record<string, string>
		expect(vars.documentTitle).toBe("Deed of Absolute Sale")
		expect(vars.reason).toBe("Incorrect party details")
		expect(vars.voidedAt).toBe("2026-10-21T02:00:00.000Z")
	})

	it("also notifies whoever requested the void", async () => {
		mockLimitChain([{ clientUserId: "client-1" }])
		mockWhereChain([
			{ email: "enp@quanbyit.com" },
			{ email: "client@outlook.com" },
			{ email: "requester@yahoo.com" },
		])

		await notify(actRow({ voidRequestedByUserId: "requester-1" }), "Client request")

		expect(sendTransactional.mock.calls.map(c => c[0])).toContain("requester@yahoo.com")
	})

	it("still notifies the notary when the act has no linked appointment", async () => {
		// No appointment lookup should happen at all.
		mockWhereChain([{ email: "enp@quanbyit.com" }])

		await notify(actRow({ appointmentId: null }), "Superseded")

		expect(mockDb.select).toHaveBeenCalledTimes(1)
		expect(sendTransactional).toHaveBeenCalledTimes(1)
		expect(sendTransactional.mock.calls[0][0]).toBe("enp@quanbyit.com")
	})

	it("never lets a mail failure roll back a committed void", async () => {
		mockLimitChain([{ clientUserId: "client-1" }])
		mockWhereChain([{ email: "enp@quanbyit.com" }])
		sendTransactional.mockRejectedValueOnce(new Error("SMTP unavailable"))

		await expect(notify(actRow(), "Incorrect party details")).resolves.toBeUndefined()
	})
})
