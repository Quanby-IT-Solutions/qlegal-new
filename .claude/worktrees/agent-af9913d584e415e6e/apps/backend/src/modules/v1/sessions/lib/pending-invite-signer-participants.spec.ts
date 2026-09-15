import { pendingInviteSignerParticipants } from "./pending-invite-signer-participants"

describe("pendingInviteSignerParticipants", () => {
	const invite = {
		id: "inv-1",
		inviteeEmail: "Witness@Example.com",
		inviteeUserId: null as string | null,
		intendedRole: "witness" as const,
		appearanceMode: "in_person" as const,
	}

	it("includes invited people who do not have a user id yet", () => {
		const rows = pendingInviteSignerParticipants({
			existingEmailsLower: new Set(["enp@example.com", "client@example.com"]),
			invites: [invite],
			sessionMode: "hybrid",
		})

		expect(rows).toEqual([
			{
				userId: "invite:inv-1",
				displayName: "witness@example.com",
				email: "witness@example.com",
				role: "guest_signer",
				pendingJoin: true,
				intendedSignerRole: "witness",
				appearanceMode: "in_person",
			},
		])
	})

	it("skips invites that already resolved to a user or whose email is listed", () => {
		expect(
			pendingInviteSignerParticipants({
				existingEmailsLower: new Set(["witness@example.com"]),
				invites: [invite],
				sessionMode: "hybrid",
			})
		).toEqual([])

		expect(
			pendingInviteSignerParticipants({
				existingEmailsLower: new Set(),
				invites: [{ ...invite, inviteeUserId: "user-1" }],
				sessionMode: "hybrid",
			})
		).toEqual([])
	})

	it("defaults hybrid guest appearance to remote when the invite did not set one", () => {
		const [row] = pendingInviteSignerParticipants({
			existingEmailsLower: new Set(),
			invites: [{ ...invite, appearanceMode: null }],
			sessionMode: "hybrid",
		})
		expect(row?.appearanceMode).toBe("remote")
	})
})
