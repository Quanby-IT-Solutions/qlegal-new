import {
	buildMeetingDocumentSignerEntries,
	countsTowardDocumentSignerCap,
	defaultLiveSignerUserIds,
	effectiveAddSignerCap,
	filterLiveRosterSignerUserIds,
	formatPresignedPartyBadge,
	participationRoleForMeetingParty,
} from "./presigned-party"

const presigned = {
	userId: "wit-1",
	signingStatus: "pre_signed" as const,
	signedAt: "2026-11-01",
	signedLocation: "Quezon City",
}

const unsigned = { userId: "prin-1", signingStatus: "to_sign" as const }

describe("defaultLiveSignerUserIds", () => {
	const participants = [
		{ userId: "enp-1", role: "enp" as const, signingStatus: undefined },
		{ userId: "prin-1", role: "client" as const, signingStatus: "to_sign" as const },
		{ userId: "wit-1", role: "guest_signer" as const, signingStatus: "pre_signed" as const },
	]

	it("defaults to ENP and to_sign parties only when nothing is assigned yet", () => {
		expect(defaultLiveSignerUserIds({ participants, enpUserId: "enp-1" })).toEqual([
			"enp-1",
			"prin-1",
		])
	})

	it("keeps live documents at ENP-only when opening with an empty assignment", () => {
		expect(
			defaultLiveSignerUserIds({
				participants: [
					{ userId: "enp-1", role: "enp" },
					{ userId: "client-1", role: "client" },
					{ userId: "guest-1", role: "guest_signer" },
				],
				enpUserId: "enp-1",
			})
		).toEqual(["enp-1"])
	})

	it("strips pre_signed ids from an existing assignment when reopening", () => {
		expect(
			defaultLiveSignerUserIds({
				participants,
				enpUserId: "enp-1",
				existingUserIds: ["wit-1", "prin-1", "enp-1"],
			})
		).toEqual(["prin-1", "enp-1"])
	})

	it("drops orphan assignment ids that are not on the meeting roster", () => {
		expect(
			defaultLiveSignerUserIds({
				participants,
				enpUserId: "enp-1",
				existingUserIds: ["orphan-ricardo", "prin-1", "enp-1"],
			})
		).toEqual(["prin-1", "enp-1"])
	})

	it("drops pending-join invite placeholders from an existing assignment", () => {
		expect(
			defaultLiveSignerUserIds({
				participants: [
					...participants,
					{
						userId: "invite:pending-1",
						role: "guest_signer",
						signingStatus: "to_sign",
						pendingJoin: true,
					},
				],
				enpUserId: "enp-1",
				existingUserIds: ["invite:pending-1", "prin-1", "enp-1"],
			})
		).toEqual(["prin-1", "enp-1"])
	})

	it("still retains the ENP when every existing assignment id is an orphan", () => {
		expect(
			defaultLiveSignerUserIds({
				participants,
				enpUserId: "enp-1",
				existingUserIds: ["orphan-a", "orphan-b"],
			})
		).toEqual(["enp-1"])
	})
})

describe("filterLiveRosterSignerUserIds", () => {
	it("keeps ENP and rostered live parties only", () => {
		expect(
			filterLiveRosterSignerUserIds({
				userIds: ["orphan-1", "wit-1", "prin-1", "enp-1"],
				participants: [
					{ userId: "enp-1", role: "enp" },
					{ userId: "prin-1", role: "client", signingStatus: "to_sign" },
					{ userId: "wit-1", role: "guest_signer", signingStatus: "pre_signed" },
				],
				enpUserId: "enp-1",
			})
		).toEqual(["prin-1", "enp-1"])
	})
})

describe("participationRoleForMeetingParty", () => {
	it("sends viewer for a pre-signed person and signer for an unsigned person", () => {
		expect(participationRoleForMeetingParty(presigned, false)).toBe("viewer")
		expect(participationRoleForMeetingParty(unsigned, false)).toBe("signer")
		expect(participationRoleForMeetingParty(undefined, false)).toBe("signer")
	})

	it("keeps the ENP as a signer even if they were tagged pre-signed", () => {
		expect(participationRoleForMeetingParty({ ...presigned, userId: "enp-1" }, true)).toBe("signer")
	})
})

describe("countsTowardDocumentSignerCap", () => {
	it("does not count pre-signed viewers against the quote cap", () => {
		expect(countsTowardDocumentSignerCap(presigned, "enp-1")).toBe(false)
		expect(countsTowardDocumentSignerCap(unsigned, "enp-1")).toBe(true)
		expect(countsTowardDocumentSignerCap({ userId: "enp-1" }, "enp-1")).toBe(true)
	})
})

describe("formatPresignedPartyBadge", () => {
	it("shows a Presigned badge with date and place when available", () => {
		expect(formatPresignedPartyBadge(presigned)).toEqual({
			label: "Presigned",
			detail: "2026-11-01 · Quezon City",
		})
	})

	it("shows a Presigned badge without detail when date and place are empty", () => {
		expect(
			formatPresignedPartyBadge({ signingStatus: "pre_signed", signedAt: null, signedLocation: "" })
		).toEqual({ label: "Presigned", detail: null })
	})

	it("returns null for unsigned or untagged people", () => {
		expect(formatPresignedPartyBadge(unsigned)).toBeNull()
		expect(formatPresignedPartyBadge({})).toBeNull()
	})
})
describe("buildMeetingDocumentSignerEntries", () => {
	it("sends viewer for a pre-signed person and signer for an unsigned person", () => {
		const entries = buildMeetingDocumentSignerEntries({
			userIds: ["wit-1", "prin-1", "enp-1"],
			roles: { "wit-1": "witness", "prin-1": "principal" },
			appearances: { "prin-1": "remote" },
			enpUserId: "enp-1",
			participants: [
				{
					userId: "wit-1",
					displayName: "W",
					email: "w@example.com",
					role: "guest_signer",
					signingStatus: "pre_signed",
				},
				{
					userId: "prin-1",
					displayName: "P",
					email: "p@example.com",
					role: "client",
					signingStatus: "to_sign",
				},
				{ userId: "enp-1", displayName: "N", email: "n@example.com", role: "enp" },
			],
		})
		expect(entries).toEqual([
			{ userId: "wit-1", role: "witness", participationRole: "viewer" },
			{
				userId: "prin-1",
				role: "principal",
				appearanceMode: "remote",
				participationRole: "signer",
			},
			{ userId: "enp-1", role: "notary", participationRole: "signer" },
		])
	})

	it("raises a too-low stored cap to the mixed live count and leaves live docs unchanged", () => {
		const participants = [
			{ userId: "enp-1", signingStatus: undefined },
			{ userId: "client-1", signingStatus: "to_sign" as const },
			{ userId: "live-1", signingStatus: "to_sign" as const },
			{ userId: "viewer-a", signingStatus: "pre_signed" as const },
			{ userId: "viewer-b", signingStatus: "pre_signed" as const },
		]
		expect(
			effectiveAddSignerCap({
				storedCap: 2,
				presignedDocument: true,
				participants,
				enpUserId: "enp-1",
			})
		).toBe(3)
		expect(
			effectiveAddSignerCap({
				storedCap: 2,
				presignedDocument: false,
				participants,
				enpUserId: "enp-1",
			})
		).toBe(2)
	})
})
