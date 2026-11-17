import { db } from "@/common/database/database.client"
import {
	qlegalSessionFallback,
	type QlegalSessionContext,
} from "@/common/session/qlegal-session.types"

import { assertEnpCommissionAllowsNotarialActs } from "../auth-profile/lib/assert-enp-commission-active"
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
	assertEnpCommissionAllowsNotarialActs: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock; update: jest.Mock }
const commission = assertEnpCommissionAllowsNotarialActs as jest.Mock

const COMMISSION_REFUSAL = "Your commission certificate must be approved before notarial acts."

/** The strict guard, as it answers for a certificate in this status. */
function commissionGuardFor(status: "approved" | "revoked" | "pending") {
	commission.mockResolvedValue(
		status === "approved" ? { ok: true } : { ok: false, detail: COMMISSION_REFUSAL }
	)
}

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

function mockAppointmentLookup(row: Record<string, unknown>) {
	const limit = jest.fn().mockResolvedValue([row])
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValue({ from })
}

function createService() {
	const service = Object.create(AppointmentsService.prototype) as AppointmentsService
	const finalizeCancellation = jest.fn(
		async (_ctx: unknown, _row: unknown, reason: string, cancelledBy: string) => ({
			id: "apt-1",
			status: "cancelled" as const,
			declineReason: reason,
			cancelledBy,
		})
	)
	const chargeEnpFullCancellationToken = jest.fn().mockResolvedValue({ charged: true })
	const applyClientNoShowIfEligible = jest.fn()
	const hasBookingAttachments = jest.fn().mockResolvedValue(false)
	Object.assign(service, {
		finalizeCancellation,
		findSucceededMeetingPaymentIntent: jest.fn().mockResolvedValue(null),
		tokens: { chargeEnpFullCancellationToken },
		applyClientNoShowIfEligible,
		hasBookingAttachments,
		assertAppointmentAccess: jest.fn(),
	})
	return {
		service,
		finalizeCancellation,
		chargeEnpFullCancellationToken,
		applyClientNoShowIfEligible,
	}
}

const enp: QlegalSessionContext = qlegalSessionFallback({ userId: "enp-1", role: "enp" })

describe("ENP cancel without an approved commission certificate (Ken, T-007)", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
		})
	})

	it.each(["revoked", "pending"] as const)(
		"an ENP whose certificate is %s can cancel their notarization booking",
		async status => {
			commissionGuardFor(status)
			const { service, finalizeCancellation, chargeEnpFullCancellationToken } = createService()
			mockAppointmentLookup(appointmentRow())

			const cancelled = await service.cancelAppointment(enp, {
				id: "apt-1",
				reason: "Client unresponsive",
				reasonCode: "client_unresponsive",
			})

			expect(cancelled.status).toBe("cancelled")
			expect(commission).not.toHaveBeenCalled()
			// Refund and notification behaviour live in finalizeCancellation and the token charge:
			// both still run exactly as before.
			expect(chargeEnpFullCancellationToken).toHaveBeenCalledWith({
				userId: "enp-1",
				appointmentId: "apt-1",
			})
			expect(finalizeCancellation).toHaveBeenCalledWith(
				enp,
				expect.objectContaining({ id: "apt-1", appointmentPurpose: "notarization" }),
				"Client unresponsive",
				"enp",
				{ reasonCode: "client_unresponsive" }
			)
		}
	)

	it.each(["revoked", "pending"] as const)(
		"an ENP whose certificate is %s is still refused the other notarial actions",
		async status => {
			commissionGuardFor(status)
			const { service, applyClientNoShowIfEligible } = createService()

			mockAppointmentLookup(appointmentRow())
			await expect(service.applyClientNoShow(enp, "apt-1")).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: COMMISSION_REFUSAL,
			})
			expect(applyClientNoShowIfEligible).not.toHaveBeenCalled()

			mockAppointmentLookup(appointmentRow({ status: "pending" }))
			await expect(service.updateStatus(enp, "apt-1", "confirmed")).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: COMMISSION_REFUSAL,
			})

			mockAppointmentLookup(appointmentRow({ status: "pending" }))
			await expect(
				service.updateStatus(enp, "apt-1", "declined", "Not available")
			).rejects.toMatchObject({ code: "FORBIDDEN", message: COMMISSION_REFUSAL })

			expect(mockDb.update).not.toHaveBeenCalled()
		}
	)

	it("an approved ENP still cancels the same way", async () => {
		commissionGuardFor("approved")
		const { service, finalizeCancellation } = createService()
		mockAppointmentLookup(appointmentRow())

		await service.cancelAppointment(enp, {
			id: "apt-1",
			reason: "Client unresponsive",
			reasonCode: "client_unresponsive",
		})
		expect(finalizeCancellation).toHaveBeenCalledTimes(1)
	})
})
