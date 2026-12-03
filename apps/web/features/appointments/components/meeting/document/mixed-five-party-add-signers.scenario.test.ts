import { shouldShowAddSigners, shouldShowPlotSignatureFields } from "./add-signers-visibility"
import type { SignerParticipant } from "./meeting-signer-types"
import {
	buildMeetingDocumentSignerEntries,
	countsTowardDocumentSignerCap,
	defaultLiveSignerUserIds,
	formatPresignedPartyBadge,
	participationRoleForMeetingParty,
} from "./presigned-party"

/**
 * Mixed pre-signed REN document, five people:
 * ENP (live notary), booking-client uploader (to_sign principal),
 * one invited unsigned principal, two invited pre-signed viewers.
 */
const ENP = "enp-1"
const UPLOADER = "client-1"
const INVITED_LIVE = "live-1"
const VIEWER_A = "viewer-a"
const VIEWER_B = "viewer-b"

const ready = {
	canManageSigning: true,
	hasDoconchainProject: true,
	plotCompleted: false,
	presignedEnpDoconchain: true,
}

const participants: SignerParticipant[] = [
	{ userId: ENP, displayName: "Atty. Rivera", email: "enp@example.com", role: "enp" },
	{
		userId: UPLOADER,
		displayName: "Maria Cruz",
		email: "maria@example.com",
		role: "client",
		intendedSignerRole: "principal",
		signingStatus: "to_sign",
	},
	{
		userId: INVITED_LIVE,
		displayName: "Ben Cruz",
		email: "ben@example.com",
		role: "guest_signer",
		intendedSignerRole: "principal",
		signingStatus: "to_sign",
	},
	{
		userId: VIEWER_A,
		displayName: "Ana Reyes",
		email: "ana@example.com",
		role: "guest_signer",
		intendedSignerRole: "principal",
		signingStatus: "pre_signed",
		signedAt: "2026-11-01",
		signedLocation: "Quezon City",
	},
	{
		userId: VIEWER_B,
		displayName: "Liza Santos",
		email: "liza@example.com",
		role: "guest_signer",
		intendedSignerRole: "witness",
		signingStatus: "pre_signed",
		signedAt: "2026-10-31",
		signedLocation: "Cebu",
	},
]

describe("mixed five-party Add signer scenario (web)", () => {
	it("keeps Add Signers until the ENP confirms the list, then replaces it with Plot", () => {
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 0 })).toBe(true)
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 3 })).toBe(true)
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 5 })).toBe(true)
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 5, signersConfirmed: true })).toBe(
			false
		)
		expect(shouldShowAddSigners({ ...ready, signerUserIdsLength: 5, plotCompleted: true })).toBe(
			false
		)

		const plotArgs = {
			declined: false,
			canManageSigning: true,
			hasDoconchainProject: true,
			presignedEnpDoconchain: true,
			signerUserIdsLength: 5,
			plotCompleted: false,
			allSignersDone: false,
			hasPlotHandler: true,
			mixedNeedsLiveSigners: true,
			pendingLiveSignersLength: 2,
			signersConfirmed: false,
		}
		expect(shouldShowPlotSignatureFields(plotArgs)).toBe(false)
		expect(shouldShowPlotSignatureFields({ ...plotArgs, signersConfirmed: true })).toBe(true)
	})

	it("shows a Presigned badge with date and place only on the two pre-signed invitees", () => {
		expect(formatPresignedPartyBadge(participants[0]!)).toBeNull()
		expect(formatPresignedPartyBadge(participants[1]!)).toBeNull()
		expect(formatPresignedPartyBadge(participants[2]!)).toBeNull()
		expect(formatPresignedPartyBadge(participants[3]!)).toEqual({
			label: "Presigned",
			detail: "2026-11-01 · Quezon City",
		})
		expect(formatPresignedPartyBadge(participants[4]!)).toEqual({
			label: "Presigned",
			detail: "2026-10-31 · Cebu",
		})
	})

	it("sends viewer for the two pre-signed people and signer for the three live people, including the ENP", () => {
		expect(participationRoleForMeetingParty(participants[0], true)).toBe("signer")
		expect(participationRoleForMeetingParty(participants[1], false)).toBe("signer")
		expect(participationRoleForMeetingParty(participants[2], false)).toBe("signer")
		expect(participationRoleForMeetingParty(participants[3], false)).toBe("viewer")
		expect(participationRoleForMeetingParty(participants[4], false)).toBe("viewer")

		const entries = buildMeetingDocumentSignerEntries({
			userIds: [UPLOADER, INVITED_LIVE, VIEWER_A, VIEWER_B, ENP],
			roles: {
				[UPLOADER]: "principal",
				[INVITED_LIVE]: "principal",
				[VIEWER_A]: "principal",
				[VIEWER_B]: "witness",
			},
			appearances: {},
			enpUserId: ENP,
			participants,
		})
		expect(entries).toEqual([
			{ userId: UPLOADER, role: "principal", participationRole: "signer" },
			{ userId: INVITED_LIVE, role: "principal", participationRole: "signer" },
			{ userId: VIEWER_A, role: "principal", participationRole: "viewer" },
			{ userId: VIEWER_B, role: "witness", participationRole: "viewer" },
			{ userId: ENP, role: "notary", participationRole: "signer" },
		])
	})

	it("counts the ENP and two live parties toward the quote cap, and excludes the two viewers", () => {
		const selected = [UPLOADER, INVITED_LIVE, VIEWER_A, VIEWER_B, ENP]
		const counted = selected.filter(id => {
			const party = participants.find(p => p.userId === id)
			return countsTowardDocumentSignerCap(party, ENP)
		})
		expect(counted).toEqual([UPLOADER, INVITED_LIVE, ENP])
		expect(counted).toHaveLength(3)
		expect(counted).not.toContain(VIEWER_A)
		expect(counted).not.toContain(VIEWER_B)
	})

	it("defaults Add Signers selection to ENP + live to_sign only (presigned are auto viewers)", () => {
		expect(defaultLiveSignerUserIds({ participants, enpUserId: ENP })).toEqual([
			ENP,
			UPLOADER,
			INVITED_LIVE,
		])
		expect(
			defaultLiveSignerUserIds({
				participants,
				enpUserId: ENP,
				existingUserIds: [UPLOADER, INVITED_LIVE, VIEWER_A, VIEWER_B, ENP],
			})
		).toEqual([UPLOADER, INVITED_LIVE, ENP])
	})
})
