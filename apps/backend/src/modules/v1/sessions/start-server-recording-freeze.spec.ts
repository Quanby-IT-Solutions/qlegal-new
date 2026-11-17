import { db } from "@/common/database/database.client"
import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"
import { NOTARIZATION_UNAVAILABLE_MESSAGE } from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"

import { SessionsService } from "./sessions.service"

const queue: unknown[][] = []

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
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

function setup(apt: Record<string, unknown>) {
	const service = Object.create(SessionsService.prototype) as SessionsService
	const startNow = jest.fn().mockResolvedValue({ recordingActive: true, reason: "started" })
	Object.assign(service, {
		assertSessionChatAccess: jest.fn().mockResolvedValue(apt),
		rateLimit: { check: jest.fn().mockResolvedValue(undefined) },
		recordingStartsInFlight: new Map(),
		startServerRecordingNow: startNow,
	})
	return { service, startNow }
}

const enp = qlegalSessionFallback({ userId: "enp-1", role: "enp" })
const notarial = { enpUserId: "enp-1", appointmentPurpose: "notarization", kind: "booking" }

describe("startServerRecording notarization freeze (T-007 review)", () => {
	beforeEach(() => {
		queue.length = 0
		jest.clearAllMocks()
	})

	it.each(["revoked", "pending"])("refuses a notarial session whose ENP is %s", async status => {
		queue.push([{ status }])
		const { service, startNow } = setup(notarial)
		await expect(service.startServerRecording(enp, "room-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: NOTARIZATION_UNAVAILABLE_MESSAGE,
		})
		expect(startNow).not.toHaveBeenCalled()
	})

	it("starts recording for an approved ENP", async () => {
		queue.push([{ status: "approved" }])
		const { service, startNow } = setup(notarial)
		await expect(service.startServerRecording(enp, "room-1")).resolves.toMatchObject({
			reason: "started",
		})
		expect(startNow).toHaveBeenCalledWith("room-1")
	})

	it.each([
		["a consultation", { ...notarial, appointmentPurpose: "consultation" }],
		["a commission hearing", { ...notarial, kind: "commission_hearing" }],
	])("never freezes %s", async (_label, apt) => {
		const { service, startNow } = setup(apt)
		await service.startServerRecording(enp, "room-1")
		expect(startNow).toHaveBeenCalled()
		expect(db.select).not.toHaveBeenCalled()
	})
})
