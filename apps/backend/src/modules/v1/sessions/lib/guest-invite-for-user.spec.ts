import { db } from "@/common/database/database.client"

import { isGuestInviteeForAppointment, listGuestInvitesForUser } from "./guest-invite-for-user"

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return {
		appointments: table,
		sessionRoomGuestInvites: table,
		sessionRooms: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

const mockDb = db as unknown as { select: jest.Mock }

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

function mockSelectWhereOnce(rows: unknown[]) {
	const where = jest.fn().mockResolvedValue(rows)
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ innerJoin })
	mockDb.select.mockReturnValueOnce({ from })
}

describe("listGuestInvitesForUser", () => {
	beforeEach(() => {
		mockDb.select.mockReset()
	})

	it("returns invites matched by user id or email", async () => {
		mockSelectLimitOnce([{ email: "Guest@Example.com " }])
		mockSelectWhereOnce([
			{
				appointmentId: "apt-1",
				intendedRole: "witness",
				appearanceMode: "remote",
			},
			{
				appointmentId: "apt-2",
				intendedRole: "principal",
				appearanceMode: "in_person",
			},
		])

		await expect(listGuestInvitesForUser("user-1")).resolves.toEqual([
			{
				appointmentId: "apt-1",
				intendedRole: "witness",
				appearanceMode: "remote",
			},
			{
				appointmentId: "apt-2",
				intendedRole: "principal",
				appearanceMode: "in_person",
			},
		])
	})
})

describe("isGuestInviteeForAppointment", () => {
	beforeEach(() => {
		mockDb.select.mockReset()
	})

	it("is true when an invite row exists for the appointment", async () => {
		mockSelectLimitOnce([{ email: "guest@example.com" }])
		const limit = jest.fn().mockResolvedValue([{ id: "invite-1" }])
		const where = jest.fn().mockReturnValue({ limit })
		const innerJoin = jest.fn().mockReturnValue({ where })
		const from = jest.fn().mockReturnValue({ innerJoin })
		mockDb.select.mockReturnValueOnce({ from })

		await expect(isGuestInviteeForAppointment("apt-1", "user-1")).resolves.toBe(true)
	})

	it("is false when no invite row exists", async () => {
		mockSelectLimitOnce([{ email: "guest@example.com" }])
		const limit = jest.fn().mockResolvedValue([])
		const where = jest.fn().mockReturnValue({ limit })
		const innerJoin = jest.fn().mockReturnValue({ where })
		const from = jest.fn().mockReturnValue({ innerJoin })
		mockDb.select.mockReturnValueOnce({ from })

		await expect(isGuestInviteeForAppointment("apt-1", "user-1")).resolves.toBe(false)
	})
})
