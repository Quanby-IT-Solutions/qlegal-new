import { appointments, documentReviewRequests, paymentIntents } from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

const state: {
	intents: Array<{ id: string }>
	deletes: unknown[]
	selectError: Error | null
	apt: Record<string, unknown> | null
	review: Record<string, unknown>
	updates: Array<{ table: unknown; values: Record<string, unknown> }>
	selectMode: "payment" | "promote"
} = {
	intents: [],
	deletes: [],
	selectError: null,
	apt: null,
	review: {},
	updates: [],
	selectMode: "payment",
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("../appointments/lib/consultation-slot-holds", () => ({
	assertNotarizationSlotsOpen: jest.fn(async () => undefined),
}))

jest.mock("../registry/lib/reserve-enb-on-quote-paid", () => ({
	AWAITING_NOTARIZATION_REASON: "awaiting",
	tryReserveEnbEntriesForPaidQuote: jest.fn(async () => undefined),
}))

jest.mock("../quicksign/lib/prune-orphan-appointment-document-links", () => ({
	pruneOrphanAppointmentDocumentLinks: jest.fn(async () => undefined),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			if (state.selectError) throw state.selectError
			const node: Record<string, unknown> = {}
			let table: unknown
			node.from = jest.fn((t: unknown) => {
				table = t
				return node
			})
			node.where = jest.fn(() => node)
			node.limit = jest.fn(async () => {
				if (state.selectMode === "payment") {
					expect(table).toBe(paymentIntents)
					return state.intents
				}
				if (table === appointments) return state.apt ? [state.apt] : []
				return [state.review]
			})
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
				p.returning = async () => {
					if (table === appointments) return state.apt ? [state.apt] : [values]
					return [state.review]
				}
				return p
			})
			return node
		}),
		delete: jest.fn((table: unknown) => ({
			where: jest.fn(async () => {
				state.deletes.push(table)
			}),
		})),
		insert: jest.fn(() => ({
			values: jest.fn(async () => {
				throw new Error("createRenMeetingFromReview must not insert a second appointment")
			}),
		})),
	},
}))

function service() {
	const warn = jest.fn()
	const instance = Object.create(DocumentReviewRequestsService.prototype) as {
		log: { warn: jest.Mock }
		removeUnusedQuoteShell(id: string | null): Promise<void>
		createRenMeetingFromReview: (
			row: Record<string, unknown>,
			input: {
				scheduledAt: Date
				durationMinutes: number
				notarizationType: "acknowledgment"
				notes?: string | null
			}
		) => Promise<Record<string, unknown>>
		loadOrderedReviewFiles: jest.Mock
		ensureConsultationDocumentsLinkedToAppointment: jest.Mock
		enqueueCalendarSync: jest.Mock
		buildEnpSessionContext: jest.Mock
		bootstrapRenMeetingQuicksignForAppointment: jest.Mock
		hybridSetupLockPatch: jest.Mock
		provisionHybridParticipantsAfterFinalize: jest.Mock
		provisionWitnessInvitesFromSigningDetails: jest.Mock
		buildAcceptQuoteResponseForApproved: jest.Mock
	}
	instance.log = { warn }
	instance.loadOrderedReviewFiles = jest.fn(async () => [])
	instance.ensureConsultationDocumentsLinkedToAppointment = jest.fn(async () => undefined)
	instance.enqueueCalendarSync = jest.fn()
	instance.buildEnpSessionContext = jest.fn(async () => ({ userId: "enp-1" }))
	instance.bootstrapRenMeetingQuicksignForAppointment = jest.fn(async () => "qs-1")
	instance.hybridSetupLockPatch = jest.fn(() => ({}))
	instance.provisionHybridParticipantsAfterFinalize = jest.fn(async () => undefined)
	instance.provisionWitnessInvitesFromSigningDetails = jest.fn(async () => undefined)
	instance.buildAcceptQuoteResponseForApproved = jest.fn(async (r: unknown) => ({
		reviewRequest: r,
		appointment: { id: (r as { approvedAppointmentId?: string }).approvedAppointmentId },
	}))
	return { instance, warn }
}

describe("removeUnusedQuoteShell", () => {
	beforeEach(() => {
		state.intents = []
		state.deletes = []
		state.selectError = null
		state.selectMode = "payment"
		state.updates = []
	})

	it("removes a quote appointment no payment ever touched", async () => {
		await service().instance.removeUnusedQuoteShell("shell-1")
		expect(state.deletes).toEqual([appointments])
	})

	it("keeps one with payment history", async () => {
		state.intents = [{ id: "intent-1" }]
		await service().instance.removeUnusedQuoteShell("shell-1")
		expect(state.deletes).toEqual([])
	})

	it("does nothing when the review has none", async () => {
		await service().instance.removeUnusedQuoteShell(null)
		expect(state.deletes).toEqual([])
	})

	it("never fails the acceptance", async () => {
		state.selectError = new Error("db down")
		const { instance, warn } = service()
		await expect(instance.removeUnusedQuoteShell("shell-1")).resolves.toBeUndefined()
		expect(state.deletes).toEqual([])
		expect(warn).toHaveBeenCalledTimes(1)
	})
})

describe("createRenMeetingFromReview", () => {
	beforeEach(() => {
		state.intents = []
		state.deletes = []
		state.selectError = null
		state.selectMode = "promote"
		state.updates = []
		state.apt = {
			id: "shell-1",
			status: "quote_sent",
			notes: null,
			bookingPaymentMethod: null,
			quotePaymentChannel: null,
		}
		state.review = { id: "rev-1", status: "quote_sent", quoteAppointmentId: "shell-1" }
	})

	it("promotes the send-quote shell instead of creating and deleting a second appointment", async () => {
		const { instance } = service()
		const scheduledAt = new Date("2026-12-01T03:00:00Z")
		const result = await instance.createRenMeetingFromReview(
			{
				id: "rev-1",
				enpUserId: "enp-1",
				clientUserId: "client-1",
				quoteAppointmentId: "shell-1",
				appointmentPurpose: "notarization",
				sessionMode: "remote",
			},
			{
				scheduledAt,
				durationMinutes: 30,
				notarizationType: "acknowledgment",
				notes: "ok",
			}
		)

		expect(state.deletes).toEqual([])
		expect(state.apt).toMatchObject({
			id: "shell-1",
			status: "confirmed",
			bookingPaymentMethod: "waived",
			scheduledAt,
		})
		expect(state.review).toMatchObject({
			status: "approved",
			approvedAppointmentId: "shell-1",
			activeQuicksignProjectId: "qs-1",
		})
		expect(result).toMatchObject({
			appointment: { id: "shell-1" },
		})
		expect(instance.bootstrapRenMeetingQuicksignForAppointment).toHaveBeenCalledWith(
			{ userId: "enp-1" },
			expect.objectContaining({ quoteAppointmentId: "shell-1" }),
			"shell-1",
			"acknowledgment"
		)
	})
})
