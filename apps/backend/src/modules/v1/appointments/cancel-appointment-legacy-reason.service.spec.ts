import { ORPCError } from "@orpc/server"

import {
	confirmedScheduleConflictReason,
	ENP_CANCEL_REASON_OPTIONS,
	labelForCancelReasonCode,
	normalizePersistedCancelReasonCode,
	resolveConfirmedCancellationReason,
	showsGenericOtherCancellationNote,
} from "@repo/contracts"

import { db } from "@/common/database/database.client"
import {
	qlegalSessionFallback,
	type QlegalSessionContext,
} from "@/common/session/qlegal-session.types"

import { assertEnpCommissionAllowsNotarialActs } from "../auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "../auth-profile/lib/assert-government-id-allows-notarial-acts"
import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { AppointmentsService } from "./appointments.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test", APPOINTMENT_SESSION_LEAD_MINUTES: 15 },
	publicAppUrl: () => "https://app.test",
	privacyPolicyUrl: () => "https://app.test/privacy-policy",
	termsUrl: () => "https://app.test/terms-of-use",
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, prop) => String(prop) })
	return new Proxy({}, { get: () => table })
})

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn().mockResolvedValue({ ok: true }),
}))

jest.mock("../auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: jest.fn().mockResolvedValue({ ok: true }),
}))

jest.mock("../auth-profile/lib/assert-enp-commission-active", () => ({
	assertEnpCommissionAllowsNotarialActs: jest.fn().mockResolvedValue({ ok: true }),
}))

const mockDb = db as unknown as { select: jest.Mock; update: jest.Mock }
const kyc = assertProfileKycVerified as jest.Mock
const governmentId = assertGovernmentIdAllowsNotarialActs as jest.Mock
const commission = assertEnpCommissionAllowsNotarialActs as jest.Mock

type CancelledBy = "client" | "enp"

function appointmentRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "apt-1",
		enpUserId: "enp-1",
		clientUserId: "client-1",
		appointmentPurpose: "notarization",
		status: "confirmed",
		...overrides,
	}
}

function mockAppointmentLookup(row: Record<string, unknown> | null) {
	const limit = jest.fn().mockResolvedValue(row ? [row] : [])
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValue({ from })
}

function createService() {
	const service = Object.create(AppointmentsService.prototype) as AppointmentsService
	const finalize = jest.fn(
		async (
			_ctx: unknown,
			_row: unknown,
			reason: string,
			cancelledBy: CancelledBy,
			opts?: { reasonCode?: string }
		) => ({
			id: "apt-1",
			status: "cancelled" as const,
			declineReason: reason.trim(),
			cancelledBy,
			cancelReasonCode: normalizePersistedCancelReasonCode(opts?.reasonCode, cancelledBy),
		})
	)
	const findPayment = jest.fn().mockResolvedValue(null)
	const chargeEnpFullCancellationToken = jest
		.fn()
		.mockResolvedValue({ charged: true, availableTokens: 4, tokenDebt: 0 })
	Object.assign(service, {
		finalizeCancellation: finalize,
		findSucceededMeetingPaymentIntent: findPayment,
		tokens: { chargeEnpFullCancellationToken },
	})
	return { service, finalize, findPayment, chargeEnpFullCancellationToken }
}

function session(userId: string, role: QlegalSessionContext["role"]): QlegalSessionContext {
	return qlegalSessionFallback({ userId, role })
}

describe("cancelAppointment legacy ENP reasons", () => {
	const enp = session("enp-1", "enp")
	const client = session("client-1", "client")

	beforeEach(() => {
		jest.clearAllMocks()
		kyc.mockResolvedValue({ ok: true })
		governmentId.mockResolvedValue({ ok: true })
		commission.mockResolvedValue({ ok: true })
		const where = jest.fn().mockResolvedValue(undefined)
		mockDb.update.mockReturnValue({ set: jest.fn().mockReturnValue({ where }) })
	})

	it("persists each authorized legacy ENP code instead of generic other", async () => {
		const { service, finalize, findPayment, chargeEnpFullCancellationToken } = createService()

		for (const option of ENP_CANCEL_REASON_OPTIONS) {
			if (option.value === "other") continue
			finalize.mockClear()
			findPayment.mockClear()
			mockAppointmentLookup(appointmentRow())

			const cancelled = await service.cancelAppointment(enp, {
				id: "apt-1",
				reason: option.label,
				reasonCode: option.value,
			})

			expect(finalize).toHaveBeenCalledWith(
				enp,
				expect.objectContaining({ id: "apt-1", status: "confirmed" }),
				option.label,
				"enp",
				{ reasonCode: option.value }
			)
			const persistedCode = cancelled.cancelReasonCode
			if (typeof persistedCode !== "string") {
				throw new Error("Expected a persisted cancel reason code")
			}
			expect(persistedCode).toBe(option.value)
			expect(cancelled.declineReason).toBe(option.label)
			expect(labelForCancelReasonCode(persistedCode, "enp")).not.toBe("Other")
			expect(showsGenericOtherCancellationNote(persistedCode, cancelled.declineReason)).toBe(false)
			expect(findPayment).toHaveBeenCalledWith("apt-1")
			expect(chargeEnpFullCancellationToken).toHaveBeenCalledWith({
				userId: "enp-1",
				appointmentId: "apt-1",
			})
		}

		expect(kyc).toHaveBeenCalled()
		expect(governmentId).toHaveBeenCalled()
		expect(commission).not.toHaveBeenCalled()
	})

	it("still requires the request-detail triad and rejects a blank or mismatched reason", async () => {
		const { service, finalize, chargeEnpFullCancellationToken } = createService()
		mockAppointmentLookup(appointmentRow({ status: "pending" }))

		await expect(
			service.cancelAppointment(client, { id: "apt-1", reason: "   ", reasonCode: "other" })
		).rejects.toBeInstanceOf(ORPCError)
		await expect(
			service.cancelAppointment(client, {
				id: "apt-1",
				reason: "Change of plans",
				reasonCode: "change_of_plans",
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		await expect(
			service.cancelAppointment(enp, {
				id: "apt-1",
				reason: confirmedScheduleConflictReason("client"),
				reasonCode: "schedule_conflict",
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(finalize).not.toHaveBeenCalled()
		expect(mockDb.update).not.toHaveBeenCalled()

		mockAppointmentLookup(appointmentRow({ status: "quote_sent" }))
		const cancelled = await service.cancelAppointment(client, {
			id: "apt-1",
			reason: "Expensive",
			reasonCode: "expensive",
		})
		expect(chargeEnpFullCancellationToken).not.toHaveBeenCalled()
		expect(cancelled.cancelReasonCode).toBe("expensive")
		expect(cancelled.declineReason).toBe("Expensive")
		expect(showsGenericOtherCancellationNote("expensive", "Expensive")).toBe(false)
	})

	it("accepts the ENP request-detail schedule sentence without collapsing it", async () => {
		const { service, finalize } = createService()
		const reason = resolveConfirmedCancellationReason("schedule_conflict", "", "enp")
		expect(reason).toBe("Schedule Conflict / Unavailable")
		if (reason === null) {
			throw new Error("expected a confirmed ENP schedule-conflict reason")
		}
		mockAppointmentLookup(appointmentRow())

		const cancelled = await service.cancelAppointment(enp, {
			id: "apt-1",
			reason,
			reasonCode: "schedule_conflict",
		})

		expect(finalize).toHaveBeenCalledWith(enp, expect.any(Object), reason, "enp", {
			reasonCode: "schedule_conflict",
		})
		expect(cancelled.cancelReasonCode).toBe("schedule_conflict")
		expect(cancelled.declineReason).toBe(reason)
	})

	it("rejects a repeated or ineligible direct cancel and does not write again", async () => {
		const { service, finalize } = createService()
		let status = "confirmed"
		finalize.mockImplementation(
			async (_ctx, _row, reason: string, cancelledBy: CancelledBy, opts) => {
				status = "cancelled"
				return {
					id: "apt-1",
					status: "cancelled" as const,
					declineReason: reason.trim(),
					cancelledBy,
					cancelReasonCode: normalizePersistedCancelReasonCode(opts?.reasonCode, cancelledBy),
				}
			}
		)

		mockAppointmentLookup(appointmentRow({ status }))
		await service.cancelAppointment(enp, {
			id: "apt-1",
			reason: "Client unresponsive",
			reasonCode: "client_unresponsive",
		})

		mockAppointmentLookup(appointmentRow({ status }))
		await expect(
			service.cancelAppointment(enp, {
				id: "apt-1",
				reason: "Client unresponsive",
				reasonCode: "client_unresponsive",
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: "Only pending, quote-sent, confirmed, or in-session appointments can be cancelled",
		})

		for (const ineligible of ["ended", "declined", "cancelled"] as const) {
			mockAppointmentLookup(appointmentRow({ status: ineligible }))
			await expect(
				service.cancelAppointment(enp, {
					id: "apt-1",
					reason: "Expensive",
					reasonCode: "expensive",
				})
			).rejects.toMatchObject({ code: "BAD_REQUEST" })
		}

		mockAppointmentLookup(appointmentRow({ status: "in_session", sessionMode: "in_person" }))
		await expect(
			service.cancelAppointment(client, {
				id: "apt-1",
				reason: "Expensive",
				reasonCode: "expensive",
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message:
				"Only pending, quote-sent, confirmed, or live REN/hybrid sessions can be cancelled by clients",
		})

		expect(finalize).toHaveBeenCalledTimes(1)
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("keeps the participant guard ahead of reason handling", async () => {
		const { service, finalize } = createService()
		mockAppointmentLookup(appointmentRow())

		await expect(
			service.cancelAppointment(session("stranger", "client"), {
				id: "apt-1",
				reason: "Client unresponsive",
				reasonCode: "client_unresponsive",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })

		expect(finalize).not.toHaveBeenCalled()
		expect(kyc).not.toHaveBeenCalled()
		expect(findPaymentCalls(service)).toBe(0)
	})
})

function findPaymentCalls(service: AppointmentsService): number {
	return (service as unknown as { findSucceededMeetingPaymentIntent: jest.Mock })
		.findSucceededMeetingPaymentIntent.mock.calls.length
}
