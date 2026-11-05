import { appointments, documentReviewRequests } from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

const state: {
	apt: Record<string, unknown> | null
	updates: Array<{ table: unknown; values: Record<string, unknown> }>
	review: Record<string, unknown>
} = { apt: null, updates: [], review: {} }

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			const node: Record<string, unknown> = {}
			let table: unknown
			node.from = jest.fn((t: unknown) => {
				table = t
				return node
			})
			node.where = jest.fn(() => node)
			node.limit = jest.fn(async () =>
				table === appointments ? (state.apt ? [state.apt] : []) : [state.review]
			)
			return node
		}),
		update: jest.fn((table: unknown) => {
			const node: Record<string, unknown> = {}
			let values: Record<string, unknown> = {}
			node.set = jest.fn((v: Record<string, unknown>) => {
				values = v
				state.updates.push({ table, values: v })
				if (table === appointments && state.apt) state.apt = { ...state.apt, ...v }
				if (table === documentReviewRequests) state.review = { ...state.review, ...v }
				return node
			})
			node.where = jest.fn(() => {
				const p = Promise.resolve(undefined) as Promise<unknown> & {
					returning?: () => Promise<unknown[]>
				}
				p.returning = async () => (state.apt ? [state.apt] : [values])
				return p
			})
			return node
		}),
	},
}))

type Finalize = (
	row: Record<string, unknown>,
	reviewId: string,
	args: { scheduledAt: Date; selectedSlot?: string | null; feeTotal: number; enpUserId: string }
) => Promise<unknown>

function service() {
	const instance = Object.create(DocumentReviewRequestsService.prototype) as Record<
		string,
		unknown
	> & { finalizeConsultationQuoteAcceptance: Finalize }
	instance.ensureQuoteAppointmentForRow = jest.fn(async () => "apt-1")
	instance.enqueueCalendarSync = jest.fn()
	instance.ensureConsultationDocumentsLinkedToAppointment = jest.fn(async () => undefined)
	instance.events = { emitToUser: jest.fn() }
	instance.notifySecretaryUsersForEnp = jest.fn()
	instance.buildAcceptQuoteResponseForApproved = jest.fn(async (r: unknown) => r)
	return instance
}

const row = { id: "rev-1", clientUserId: "client-1", appointmentPurpose: "consultation" }
const scheduledAt = new Date("2026-11-10T02:00:00Z")

describe("finalizeConsultationQuoteAcceptance", () => {
	beforeEach(() => {
		state.apt = { id: "apt-1", status: "pending" }
		state.updates = []
		state.review = { id: "rev-1", status: "quoted" }
	})

	it("confirms a ₱0 consultation quote with no payment and approves the review", async () => {
		const s = service()
		const result = (await s.finalizeConsultationQuoteAcceptance(row, "rev-1", {
			scheduledAt,
			feeTotal: 0,
			enpUserId: "enp-1",
		})) as Record<string, unknown>
		expect(s.ensureQuoteAppointmentForRow).toHaveBeenCalledWith(row, undefined, {
			allowZeroFee: true,
		})
		expect(state.apt).toMatchObject({
			status: "confirmed",
			canStart: true,
			scheduledAt,
			appointmentPurpose: "consultation",
			bookingPaymentMethod: "waived",
			quotePaymentChannel: "waived",
		})
		expect(result).toMatchObject({ status: "approved", approvedAppointmentId: "apt-1" })
	})

	it("still requires payment before accepting a paid consultation quote", async () => {
		const s = service()
		await expect(
			s.finalizeConsultationQuoteAcceptance(row, "rev-1", {
				scheduledAt,
				feeTotal: 500,
				enpUserId: "enp-1",
			})
		).rejects.toThrow("Complete payment before accepting this quote")
		expect(state.updates).toEqual([])
	})

	it("accepts a paid consultation quote once its appointment is confirmed", async () => {
		state.apt = { id: "apt-1", status: "confirmed", bookingPaymentMethod: "online" }
		const s = service()
		const result = (await s.finalizeConsultationQuoteAcceptance(row, "rev-1", {
			scheduledAt,
			feeTotal: 500,
			enpUserId: "enp-1",
		})) as Record<string, unknown>
		expect(state.apt).toMatchObject({ bookingPaymentMethod: "online", canStart: true })
		expect(result).toMatchObject({ status: "approved" })
	})
})
