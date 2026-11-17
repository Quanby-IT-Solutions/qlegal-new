import { db } from "@/common/database/database.client"
import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"
import { NOTARIZATION_UNAVAILABLE_MESSAGE } from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"

import { AppointmentsService } from "./appointments.service"

const queue: unknown[][] = []

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test", APPOINTMENT_SESSION_LEAD_MINUTES: 15 },
	publicAppUrl: () => "https://app.test",
	privacyPolicyUrl: () => "https://app.test/privacy-policy",
	termsUrl: () => "https://app.test/terms-of-use",
}))
jest.mock("@/common/database/database.client", () => {
	/** Every `select()` chain answers with the next queued rows, via `.limit()` or a bare await. */
	const chain = (): unknown => {
		const rows = queue.shift() ?? []
		const self: Record<string, unknown> = {}
		for (const m of ["from", "innerJoin", "leftJoin", "where", "orderBy"]) self[m] = () => self
		self.limit = () => Promise.resolve(rows)
		self.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
			Promise.resolve(rows).then(ok, ko)
		return self
	}
	return { db: { select: jest.fn(() => chain()) } }
})

const STOP = new Error("past the freeze")

function setup(apt: Record<string, unknown>) {
	const service = Object.create(AppointmentsService.prototype) as AppointmentsService
	const quoteExternalPayment = {
		issueCashExtensionPayment: jest.fn().mockRejectedValue(STOP),
		issueExtensionPayment: jest.fn().mockRejectedValue(STOP),
		latestOpenIntent: jest.fn().mockRejectedValue(STOP),
		rejectCashExtensionPayment: jest.fn().mockResolvedValue({}),
		rejectProof: jest.fn().mockResolvedValue({}),
	}
	Object.assign(service, {
		loadRenExtensionAppointment: jest.fn().mockResolvedValue(apt),
		resolveExtensionPolicyForAppointment: jest
			.fn()
			.mockResolvedValue({ extensionPhp: 500, blockMinutes: 15 }),
		quoteExternalPayment,
		emitMeetingPaymentRefresh: jest.fn(),
		getMeetingPaymentStatus: jest.fn().mockResolvedValue({ ok: true }),
	})
	return { service, quoteExternalPayment }
}

const client = qlegalSessionFallback({ userId: "client-1", role: "client" })
const enp = qlegalSessionFallback({ userId: "enp-1", role: "enp" })
const notarial = {
	id: "apt-1",
	enpUserId: "enp-1",
	clientUserId: "client-1",
	title: "REN",
	appointmentPurpose: "notarization",
	kind: "booking",
	status: "in_session",
}

const paying: [string, (s: AppointmentsService) => Promise<unknown>][] = [
	["createRenExtensionCashPayment", s => s.createRenExtensionCashPayment(client, "apt-1")],
	["confirmRenExtensionCashPayment", s => s.confirmRenExtensionCashPayment(enp, "apt-1")],
	["createRenExtensionExternalPayment", s => s.createRenExtensionExternalPayment(client, "apt-1")],
	[
		"submitRenExtensionExternalProof",
		s =>
			s.submitRenExtensionExternalProof(client, {
				id: "apt-1",
				proofFileObjectId: "f-1",
			} as never),
	],
	["confirmRenExtensionExternalPayment", s => s.confirmRenExtensionExternalPayment(enp, "apt-1")],
]

describe("REN extra meeting time payments: notarization freeze (T-007, merged dev)", () => {
	beforeEach(() => {
		queue.length = 0
		jest.clearAllMocks()
	})

	it.each(paying)("%s is refused while the ENP's certificate is revoked", async (_name, call) => {
		queue.push([{ status: "revoked" }])
		const { service } = setup(notarial)
		await expect(call(service)).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: NOTARIZATION_UNAVAILABLE_MESSAGE,
		})
	})

	it.each(paying)("%s goes on for an approved ENP", async (_name, call) => {
		queue.push([{ status: "approved" }])
		const { service } = setup(notarial)
		await expect(call(service)).rejects.not.toMatchObject({ code: "FORBIDDEN" })
		expect(db.select).toHaveBeenCalled()
	})

	it("a consultation's extra time is never frozen", async () => {
		const { service, quoteExternalPayment } = setup({
			...notarial,
			appointmentPurpose: "consultation",
		})
		await expect(service.createRenExtensionCashPayment(client, "apt-1")).rejects.toBe(STOP)
		expect(quoteExternalPayment.issueCashExtensionPayment).toHaveBeenCalled()
	})

	it("the ENP can still reject a cash or external extension payment while revoked", async () => {
		queue.push([{ status: "revoked" }], [{ status: "revoked" }])
		const { service, quoteExternalPayment } = setup(notarial)
		Object.assign(quoteExternalPayment, {
			latestOpenIntent: jest.fn().mockResolvedValue({ metadata: { renMeetingExtension: true } }),
		})
		await expect(service.rejectRenExtensionCashPayment(enp, "apt-1")).resolves.toEqual({
			ok: true,
		})
		await expect(
			service.rejectRenExtensionExternalPayment(enp, {
				id: "apt-1",
				reason: "Wrong amount",
			} as never)
		).resolves.toEqual({ ok: true })
		expect(db.select).not.toHaveBeenCalled()
	})
})
