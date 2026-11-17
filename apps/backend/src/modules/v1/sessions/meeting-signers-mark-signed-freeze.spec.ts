import { db } from "@/common/database/database.client"
import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"
import { NOTARIZATION_UNAVAILABLE_MESSAGE } from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"

import { MeetingSignersService } from "./meeting-signers.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn(), select: jest.fn() },
}))

const mockDb = db as unknown as { update: jest.Mock; select: jest.Mock }

/** Each `db.select()` answers with the next queued rows, via `.limit()` or a bare await. */
function queueSelects(results: unknown[][]) {
	mockDb.select.mockReset()
	for (const rows of results) {
		mockDb.select.mockImplementationOnce(() => ({
			from: () => ({
				where: () => Object.assign(Promise.resolve(rows), { limit: () => Promise.resolve(rows) }),
			}),
		}))
	}
}

function appointment(overrides: Record<string, unknown> = {}) {
	return {
		id: "apt-1",
		enpUserId: "enp-1",
		clientUserId: "client-1",
		appointmentPurpose: "notarization",
		kind: "booking",
		status: "in_session",
		...overrides,
	}
}

function setup(apt: Record<string, unknown>) {
	const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
	const assertDocumentOnAppointment = jest.fn().mockResolvedValue(undefined)
	const scheduleMeetingDocumentCompletionJobs = jest.fn()
	Object.assign(service, {
		loadAppointmentForMeeting: jest.fn().mockResolvedValue(apt),
		assertCanParticipateInMeeting: jest.fn().mockResolvedValue(undefined),
		assertDocumentOnAppointment,
		loadQuicksignProjectForDocument: jest.fn().mockResolvedValue(null),
		scheduleMeetingDocumentCompletionJobs,
	})
	return { service, assertDocumentOnAppointment, scheduleMeetingDocumentCompletionJobs }
}

const signer = qlegalSessionFallback({ userId: "client-1", role: "client" })
const alreadySigned = [[{ id: "sig-1", status: "signed" }], [{ status: "signed" }]]

describe("markSignedForCurrentUser notarization freeze (T-007, Ken)", () => {
	beforeEach(() => jest.clearAllMocks())

	it.each(["revoked", "pending"])(
		"refuses when the assigned ENP's certificate is %s",
		async status => {
			queueSelects([[{ status }]])
			const { service, assertDocumentOnAppointment } = setup(appointment())

			await expect(
				service.markSignedForCurrentUser(signer, "apt-1", "doc-1")
			).rejects.toMatchObject({ code: "FORBIDDEN", message: NOTARIZATION_UNAVAILABLE_MESSAGE })
			expect(assertDocumentOnAppointment).not.toHaveBeenCalled()
			expect(mockDb.select).toHaveBeenCalledTimes(1)
		}
	)

	it("allows signing when the assigned ENP's certificate is approved", async () => {
		queueSelects([[{ status: "approved" }], ...alreadySigned])
		const { service, scheduleMeetingDocumentCompletionJobs } = setup(appointment())

		await expect(service.markSignedForCurrentUser(signer, "apt-1", "doc-1")).resolves.toEqual({
			ok: true,
		})
		expect(scheduleMeetingDocumentCompletionJobs).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			documentId: "doc-1",
		})
	})

	it.each([
		["a consultation", { appointmentPurpose: "consultation" }],
		["a commission hearing", { kind: "commission_hearing" }],
	])("stays exempt for %s, even with a revoked certificate", async (_label, overrides) => {
		// No certificate read is queued: the freeze must not look at it.
		queueSelects(alreadySigned)
		const { service } = setup(appointment(overrides))

		await expect(service.markSignedForCurrentUser(signer, "apt-1", "doc-1")).resolves.toEqual({
			ok: true,
		})
		expect(mockDb.select).toHaveBeenCalledTimes(2)
	})
})
