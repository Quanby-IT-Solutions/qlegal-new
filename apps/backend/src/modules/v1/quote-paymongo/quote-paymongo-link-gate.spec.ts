jest.mock("@/services/tlpe/tlpe-callback-url", () => ({
	paymongoBookingQuotePaymentCallbackUrl: (id: string) => `https://example.test/return/${id}`,
}))

jest.mock("@/config/env.config", () => ({
	env: {
		PAYMONGO_WEBHOOK_URL: undefined,
		BACKEND_PUBLIC_URL: undefined,
		DATA_ENCRYPTION_KEY: "test",
	},
}))



import {
	PAYMONGO_ENP_NOT_LINKED_MESSAGE,
	QuotePaymongoService,
} from "./quote-paymongo.service"

type Row = Record<string, unknown>

const state: {
	intent: Row | null
	apt: Row | null
	updates: Row[]
} = { intent: null, apt: null, updates: [] }

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({
			from: (table: unknown) => ({
				where: () => ({
					limit: async () => {
						const schema = jest.requireActual("@repo/db/schema")
						if (table === schema.paymentIntents) return state.intent ? [state.intent] : []
						if (table === schema.appointments) return state.apt ? [state.apt] : []
						return []
					},
				}),
			}),
		}),
		update: () => ({
			set: (values: Row) => ({
				where: () => ({
					returning: async () => {
						state.updates.push(values)
						return [{ ...(state.intent ?? {}), ...values }]
					},
				}),
			}),
		}),
	},
}))

jest.mock("@/modules/v1/appointments/lib/resolve-meeting-session-fee-total", () => ({
	resolveMeetingSessionFeeTotal: jest.fn(),
}))
jest.mock("@/modules/v1/appointments/lib/resolve-upload-limit-mb", () => ({
	resolveUploadLimitMbForAppointment: jest.fn(),
}))
jest.mock("@/modules/v1/document-review-requests/lib/ctc-quote-appointment", () => ({
	findCtcReviewForQuoteAppointment: jest.fn(),
}))


function makeService(link: Row | null | Error) {
	const createCheckoutSession = jest.fn().mockResolvedValue({ id: "cs_1", url: "https://pay/cs_1" })
	const paymongo = { isConfigured: () => true, createCheckoutSession }
	const childAccounts = {
		activeLinkForEnp: jest.fn(async () => {
			if (link instanceof Error) throw link
			return link
		}),
		routingForEnp: jest.fn(async () => {
			if (!link || link instanceof Error) return { kind: "platform" }
			if (link.status !== "linked") throw new Error("PayMongo rejected this notary's linked PayMongo account.")
			return { kind: "child", childAccountId: link.childAccountId, tradeName: null }
		}),
		noteChildRejected: jest.fn(),
	}
	const svc = new QuotePaymongoService(paymongo as never, childAccounts as never)
	return { svc, createCheckoutSession, childAccounts }
}

describe("QuotePaymongoService ENP link gating", () => {
	beforeEach(() => {
		state.intent = {
			id: "pi-1",
			appointmentId: "apt-1",
			provider: "paymongo",
			status: "pending",
			amount: 500,
			description: "Notarial quote",
			metadata: {},
		}
		state.apt = { enpUserId: "enp-1" }
		state.updates = []
	})

	it("reports linked only for an active, verified link", async () => {
		await expect(
			makeService({ childAccountId: "org_1", status: "linked" }).svc.isEnpPaymongoLinked("enp-1")
		).resolves.toBe(true)
		await expect(makeService(null).svc.isEnpPaymongoLinked("enp-1")).resolves.toBe(false)
		await expect(
			makeService({ childAccountId: "org_1", status: "invalid" }).svc.isEnpPaymongoLinked("enp-1")
		).resolves.toBe(false)
		await expect(makeService(new Error("db down")).svc.isEnpPaymongoLinked("enp-1")).resolves.toBe(
			false
		)
	})

	it("refuses checkout for an unlinked ENP instead of using the Quanby account", async () => {
		const { svc, createCheckoutSession } = makeService(null)
		await svc.attemptIssue("pi-1")
		expect(createCheckoutSession).not.toHaveBeenCalled()
		const last = state.updates.at(-1) as { metadata?: { lastError?: string } }
		expect(last.metadata?.lastError).toBe(PAYMONGO_ENP_NOT_LINKED_MESSAGE)
	})

	it("refuses checkout when the linked child was rejected (no fallback)", async () => {
		const { svc, createCheckoutSession } = makeService({ childAccountId: "org_1", status: "invalid" })
		await svc.attemptIssue("pi-1")
		expect(createCheckoutSession).not.toHaveBeenCalled()
		const last = state.updates.at(-1) as { metadata?: { lastError?: string } }
		expect(last.metadata?.lastError).toMatch(/rejected this notary's linked PayMongo account/)
	})

	it("creates the checkout on the ENP child account when linked", async () => {
		const { svc, createCheckoutSession } = makeService({ childAccountId: "org_1", status: "linked" })
		await svc.attemptIssue("pi-1")
		expect(createCheckoutSession).toHaveBeenCalledWith(
			expect.objectContaining({ childAccountId: "org_1" })
		)
	})
})
