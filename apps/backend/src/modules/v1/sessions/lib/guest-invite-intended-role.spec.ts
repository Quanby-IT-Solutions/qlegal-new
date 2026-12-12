import { db } from "@/common/database/database.client"

import {
	resolveGuestInviteIntendedRoleForAppointment,
	resolveGuestInviteIntendedRoleForUser,
} from "./guest-invite-intended-role"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const mockDb = db as unknown as { select: jest.Mock }

function selectRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

describe("resolveGuestInviteIntendedRoleForUser", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns the invite intendedRole for a bound invitee", async () => {
		selectRows([{ intendedRole: "principal" }])

		await expect(
			resolveGuestInviteIntendedRoleForUser("room-1", "user-1", {
				userEmail: "p@example.test",
			})
		).resolves.toBe("principal")
	})

	it("falls back to the room default when the invite role is unset", async () => {
		selectRows([{ intendedRole: null }])

		await expect(
			resolveGuestInviteIntendedRoleForUser("room-1", "user-1", {
				userEmail: "w@example.test",
				roomFallback: "witness",
			})
		).resolves.toBe("witness")
	})

	it("returns null when no invite matches", async () => {
		selectRows([])

		await expect(
			resolveGuestInviteIntendedRoleForUser("room-1", "user-1", {
				userEmail: "nobody@example.test",
			})
		).resolves.toBeNull()
	})
})

describe("resolveGuestInviteIntendedRoleForAppointment", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("resolves through the appointment session room", async () => {
		selectRows([{ id: "room-1", guestInviteIntendedRole: "witness" }])
		selectRows([{ intendedRole: "principal" }])

		await expect(
			resolveGuestInviteIntendedRoleForAppointment(
				"apt-1",
				"user-1",
				"p@example.test"
			)
		).resolves.toBe("principal")
	})

	it("returns null when the appointment has no session room", async () => {
		selectRows([])

		await expect(
			resolveGuestInviteIntendedRoleForAppointment("apt-missing", "user-1")
		).resolves.toBeNull()
	})
})
