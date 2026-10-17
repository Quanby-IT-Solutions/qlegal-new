import { readFileSync } from "node:fs"
import { join } from "node:path"

import { db } from "@/common/database/database.client"

import { isReviewManagedAppointment } from "./lib/is-review-managed-appointment"
import { MeetingSignersService } from "./meeting-signers.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))
jest.mock("./lib/is-review-managed-appointment", () => ({
	REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE:
		"Participants are set on the quote and can no longer be changed.",
	isReviewManagedAppointment: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock }
const mockIsReviewManaged = isReviewManagedAppointment as jest.Mock

type Signer = { userId: string; role: string; appearanceMode?: "in_person" | "remote" }

describe("MeetingSignersService quote participant modes", () => {
	const apt = {
		id: "apt-1",
		sessionMode: "hybrid",
		enpUserId: "enp-1",
		clientUserId: "client-1",
	}
	const userMeta = new Map([
		["client-1", { firstName: "C", lastName: "L", email: "client@example.com" }],
		["guest-1", { firstName: "G", lastName: "One", email: "guest1@example.com" }],
		["guest-2", { firstName: "G", lastName: "Two", email: "guest2@example.com" }],
		["enp-1", { firstName: "E", lastName: "N", email: "enp@example.com" }],
	])

	function setup() {
		mockDb.select.mockReset()
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({ limit: jest.fn().mockResolvedValue([{ id: "room-1" }]) }),
			}),
		})
		mockIsReviewManaged.mockReset().mockResolvedValue(true)
		const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
		const loadInvites = jest.fn().mockResolvedValue([
			{
				id: "inv-1",
				inviteeUserId: "guest-1",
				inviteeEmail: "guest1@example.com",
				intendedRole: "witness",
				appearanceMode: "in_person",
			},
			{
				id: "inv-2",
				inviteeUserId: null,
				inviteeEmail: "guest2@example.com",
				intendedRole: "principal",
				appearanceMode: "remote",
			},
		])
		;(service as unknown as { loadGuestInviteRows: jest.Mock }).loadGuestInviteRows = loadInvites
		const enforce = (
			service as unknown as {
				enforceQuoteParticipantModes: (
					apt: Record<string, unknown>,
					signers: Signer[],
					meta: typeof userMeta
				) => Promise<void>
			}
		).enforceQuoteParticipantModes.bind(service)
		return { enforce, loadInvites }
	}

	it("rejects changing a quote participant's IEN/REN mode", async () => {
		const { enforce } = setup()

		await expect(
			enforce(apt, [{ userId: "guest-1", role: "witness", appearanceMode: "remote" }], userMeta)
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Participants are set on the quote and can no longer be changed.",
		})
		expect(mockIsReviewManaged).toHaveBeenCalledWith("apt-1")
	})

	it("matches a participant by email when the invite has no account yet", async () => {
		const { enforce } = setup()

		await expect(
			enforce(
				apt,
				[{ userId: "guest-2", role: "principal", appearanceMode: "in_person" }],
				userMeta
			)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("accepts an unchanged resubmit and fills a missing mode from the invite", async () => {
		const { enforce } = setup()
		const signers: Signer[] = [
			{ userId: "guest-1", role: "witness", appearanceMode: "in_person" },
			{ userId: "guest-2", role: "principal" },
			{ userId: "enp-1", role: "notary" },
		]

		await expect(enforce(apt, signers, userMeta)).resolves.toBeUndefined()
		expect(signers[0]?.appearanceMode).toBe("in_person")
		expect(signers[1]?.appearanceMode).toBe("remote")
		expect(signers[2]?.appearanceMode).toBeUndefined()
	})

	it("leaves the booking client's own mode alone", async () => {
		const { enforce, loadInvites } = setup()
		loadInvites.mockResolvedValue([
			{
				id: "inv-c",
				inviteeUserId: "client-1",
				inviteeEmail: "client@example.com",
				intendedRole: "principal",
				appearanceMode: "remote",
			},
		])

		await expect(
			enforce(
				apt,
				[{ userId: "client-1", role: "principal", appearanceMode: "in_person" }],
				userMeta
			)
		).resolves.toBeUndefined()
	})

	it("does nothing on hybrid bookings the quote does not manage", async () => {
		const { enforce, loadInvites } = setup()
		mockIsReviewManaged.mockResolvedValue(false)

		await expect(
			enforce(apt, [{ userId: "guest-1", role: "witness", appearanceMode: "remote" }], userMeta)
		).resolves.toBeUndefined()
		expect(loadInvites).not.toHaveBeenCalled()
	})

	it("does nothing on non-hybrid bookings", async () => {
		const { enforce } = setup()

		await expect(
			enforce(
				{ ...apt, sessionMode: "remote" },
				[{ userId: "guest-1", role: "witness", appearanceMode: "remote" }],
				userMeta
			)
		).resolves.toBeUndefined()
		expect(mockIsReviewManaged).not.toHaveBeenCalled()
	})

	it("runs the check in setMeetingDocumentSigners before any signer rows are replaced", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const body = source.slice(start, source.indexOf("\n\t}\n", start))
		const guard = body.indexOf(
			"await this.enforceQuoteParticipantModes(apt, orderedSigners, userMeta)"
		)
		const firstDelete = body.indexOf(".delete(meetingSignatureRequests)")

		expect(guard).toBeGreaterThan(-1)
		expect(firstDelete).toBeGreaterThan(guard)
	})
})
