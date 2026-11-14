import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	normalizeSessionSignerRoles,
	normalizeSessionSignerRolesForSigningMode,
} from "@repo/contracts"

import {
	CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE,
	effectivePreSignedSignerCap,
	isUploadPartyToSign,
	meetingAssignmentsFromChecklistPlan,
	planPreSignedChecklistSigners,
	plotSyncGuestSignersFromQuicksignRows,
	partitionQuicksignPlotGuests,
	plotSyncDoconchainRoleForGuest,
	shouldResyncQuicksignOriginalFromReview,
	checklistSignerParticipationRole,
	shouldGateQuicksignGeneratePlotLink,
	shouldShowIenPrepareChecklist,
	splitSignerName,
} from "./ien-prepare-signers"

const mixedParties = [
	{
		partyIndex: 0,
		name: "chano montesor",
		email: "chano@example.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 1,
		name: "Invited Live",
		firstName: "Invited",
		lastName: "Live",
		email: "ben@example.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 2,
		name: "Ana Viewer",
		email: "ana@example.com",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-01",
		signedLocation: "Quezon City",
	},
	{
		partyIndex: 3,
		name: "Liza Witness",
		email: "liza@example.com",
		role: "witness" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-10-31",
		signedLocation: "Cebu",
	},
]

const allPresignedViewers = [
	{ firstName: "Ana", lastName: "Viewer", email: "ana@example.com" },
	{ firstName: "Liza", lastName: "Witness", email: "liza@example.com" },
]

describe("ien-prepare-signers", () => {
	it("does not invent a second seat when normalizing pre-signed ENP-only quote roles", () => {
		expect(normalizeSessionSignerRoles(["enp"], 1)).toEqual(["enp", "principal"])
		expect(normalizeSessionSignerRolesForSigningMode(["enp"], "pre_signed", 1)).toEqual(["enp"])
		expect(normalizeSessionSignerRolesForSigningMode(["enp"], "pre_signed", 2).length).toBeGreaterThanOrEqual(1)
	})

	it("treats pre_signed and status-less pre-signed parties as viewers", () => {
		expect(isUploadPartyToSign({ signingStatus: "to_sign" }, "pre_signed")).toBe(true)
		expect(isUploadPartyToSign({ signingStatus: "pre_signed" }, "pre_signed")).toBe(false)
		expect(isUploadPartyToSign({ signingStatus: null }, "pre_signed")).toBe(false)
	})

	it("gates plot only for pre_signed documents that have upload parties and are unconfirmed", () => {
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "pre_signed",
				signersConfirmedAt: null,
				uploadPartyCount: 4,
			})
		).toBe(true)
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "pre_signed",
				signersConfirmedAt: new Date(),
				uploadPartyCount: 4,
			})
		).toBe(false)
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "live",
				signersConfirmedAt: null,
				uploadPartyCount: 2,
			})
		).toBe(false)
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "pre_signed",
				signersConfirmedAt: null,
				uploadPartyCount: 0,
			})
		).toBe(false)
		expect(shouldShowIenPrepareChecklist({ signingMode: "live", uploadPartyCount: 3 })).toBe(false)
	})

	it("plans signers on a pre_signed project with no existing principal row", () => {
		const result = planPreSignedChecklistSigners({
			selectedEmails: ["chano@example.com", "ben@example.com"],
			uploadParties: mixedParties,
			storedCap: 1,
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.plan.primaryPrincipal).toEqual({
			firstName: "chano",
			lastName: "montesor",
			email: "chano@example.com",
		})
		expect(result.plan.additionalPrincipals).toEqual([
			{ firstName: "Invited", lastName: "Live", email: "ben@example.com" },
		])
		expect(result.plan.witnesses).toEqual([])
		expect(result.plan.viewers).toEqual(allPresignedViewers)
		expect(1 + 2).toBeLessThanOrEqual(effectivePreSignedSignerCap({ storedCap: 1, toSignCount: 2 }))
	})

	it("includes every presigned party as a viewer when presignedViewers is omitted", () => {
		const result = planPreSignedChecklistSigners({
			selectedEmails: ["ben@example.com"],
			uploadParties: mixedParties,
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.plan.viewers).toEqual(allPresignedViewers)
		const assignments = meetingAssignmentsFromChecklistPlan({
			plan: result.plan,
			enpEmail: "enp@example.com",
			uploadParties: mixedParties,
		})
		expect(assignments).toEqual([
			{ email: "ben@example.com", role: "principal", participationRole: "signer" },
			{ email: "ana@example.com", role: "principal", participationRole: "viewer" },
			{ email: "liza@example.com", role: "witness", participationRole: "viewer" },
			{ email: "enp@example.com", role: "notary", participationRole: "signer" },
		])
	})

	it("excludes all presigned parties when presignedViewers is an empty array", () => {
		const result = planPreSignedChecklistSigners({
			selectedEmails: ["ben@example.com"],
			uploadParties: mixedParties,
			presignedViewers: [],
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.plan.viewers).toEqual([])
		const assignments = meetingAssignmentsFromChecklistPlan({
			plan: result.plan,
			enpEmail: "enp@example.com",
			uploadParties: mixedParties,
		})
		const emails = assignments.map(row => row.email)
		expect(emails).toEqual(["ben@example.com", "enp@example.com"])
		expect(emails).not.toContain("ana@example.com")
		expect(emails).not.toContain("liza@example.com")
	})

	it("includes only the explicitly selected presigned viewers and does not count them toward the cap", () => {
		const result = planPreSignedChecklistSigners({
			selectedEmails: ["chano@example.com", "ben@example.com"],
			uploadParties: mixedParties,
			storedCap: 1,
			presignedViewers: [{ firstName: "Liza", lastName: "Witness", email: "liza@example.com" }],
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.plan.viewers).toEqual([
			{ firstName: "Liza", lastName: "Witness", email: "liza@example.com" },
		])
		const assignments = meetingAssignmentsFromChecklistPlan({
			plan: result.plan,
			enpEmail: "enp@example.com",
			uploadParties: mixedParties,
		})
		const liza = assignments.find(row => row.email === "liza@example.com")
		expect(liza).toEqual({ email: "liza@example.com", role: "witness", participationRole: "viewer" })
		expect(assignments.map(row => row.email)).not.toContain("ana@example.com")
	})

	it("allows a confirm-only save when no to_sign parties are selected", () => {
		const allPresigned = mixedParties.map(party =>
			party.signingStatus === "to_sign"
				? { ...party, signingStatus: "pre_signed" as const, signedAt: "2026-11-01", signedLocation: "Manila" }
				: party
		)
		const result = planPreSignedChecklistSigners({
			selectedEmails: [],
			uploadParties: allPresigned,
			storedCap: 1,
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.plan.primaryPrincipal).toBeNull()
		expect(result.plan.additionalPrincipals).toEqual([])
		expect(result.plan.witnesses).toEqual([])
		expect(result.plan.viewers.map(viewer => viewer.email)).toEqual([
			"chano@example.com",
			"ben@example.com",
			"ana@example.com",
			"liza@example.com",
		])
	})

	it("rejects presigned or unknown emails as session signers and does not enroll unselected to_sign parties", () => {
		expect(
			planPreSignedChecklistSigners({
				selectedEmails: ["ana@example.com"],
				uploadParties: mixedParties,
			}).ok
		).toBe(false)

		const selected = planPreSignedChecklistSigners({
			selectedEmails: ["ben@example.com"],
			uploadParties: mixedParties,
			presignedViewers: [],
		})
		expect(selected.ok).toBe(true)
		if (!selected.ok) return
		const assignments = meetingAssignmentsFromChecklistPlan({
			plan: selected.plan,
			enpEmail: "enp@example.com",
			uploadParties: mixedParties,
		})
		const emails = assignments.map(row => row.email)
		expect(emails).toEqual(["ben@example.com", "enp@example.com"])
		expect(emails).not.toContain("chano@example.com")
		expect(emails).not.toContain("ana@example.com")
		expect(emails).not.toContain("liza@example.com")
		expect(assignments.every(row => row.participationRole === "signer")).toBe(true)
	})

	it("does not re-add an excluded presigned party during plot viewer sync", () => {
		const guests = plotSyncGuestSignersFromQuicksignRows(
			[
				{ email: "enp@example.com", role: "notary" },
				{ email: "ben@example.com", role: "principal" },
				{ email: "liza@example.com", role: "witness", signedAt: new Date("2026-10-31") },
			],
			"enp@example.com"
		)
		expect(guests.map(row => row.email)).toEqual(["ben@example.com", "liza@example.com"])
		expect(guests.map(row => row.email)).not.toContain("ana@example.com")
		expect(checklistSignerParticipationRole({ role: "witness", signedAt: new Date() })).toBe("viewer")
		expect(checklistSignerParticipationRole({ role: "principal", signedAt: null })).toBe("signer")
	})

	it("registers mixed to_sign parties as DocOnChain Signers and selected presigned as Viewers", () => {
		const guests = [
			{ email: "chano@example.com", role: "principal" as const, signedAt: null },
			{ email: "luke@example.com", role: "principal" as const, signedAt: null },
			{ email: "presigned@example.com", role: "principal" as const, signedAt: new Date("2026-11-01") },
		]
		expect(plotSyncDoconchainRoleForGuest({ preSignedEnpOnly: true, signedAt: null })).toBe("Signer")
		expect(
			plotSyncDoconchainRoleForGuest({
				preSignedEnpOnly: true,
				signedAt: new Date("2026-11-01"),
			})
		).toBe("Viewer")
		const partitioned = partitionQuicksignPlotGuests(guests, true)
		expect(partitioned.signers.map(row => row.email)).toEqual([
			"chano@example.com",
			"luke@example.com",
		])
		expect(partitioned.viewers.map(row => row.email)).toEqual(["presigned@example.com"])
		expect(partitionQuicksignPlotGuests(guests, true).viewers.map(row => row.email)).not.toContain(
			"excluded@example.com"
		)
		// Pure presigned: every guest already has signedAt, so only Viewers remain.
		const purePresigned = partitionQuicksignPlotGuests(
			[{ email: "ana@example.com", role: "principal" as const, signedAt: new Date() }],
			true
		)
		expect(purePresigned.signers).toEqual([])
		expect(purePresigned.viewers.map(row => row.email)).toEqual(["ana@example.com"])
		// Live IEN: every guest stays a Signer.
		expect(partitionQuicksignPlotGuests(guests, false)).toEqual({ viewers: [], signers: guests })
	})

	it("keeps an invited to_sign Client as a Signer when the uploader principal is unchecked and a presigned party is a Viewer", () => {
		const parties = [
			{
				partyIndex: 0,
				name: "chano montesor",
				email: "chano@example.com",
				role: "client" as const,
				signingStatus: "to_sign" as const,
				signedAt: null,
			},
			{
				partyIndex: 1,
				name: "zcxzcxzcx",
				email: "clienttestaccount@yopmail.com",
				role: "client" as const,
				signingStatus: "pre_signed" as const,
				signedAt: "2026-11-01",
			},
			{
				partyIndex: 2,
				name: "rfqwedasd ntjyukhjk",
				email: "luketest01@yopmail.com",
				role: "client" as const,
				signingStatus: "to_sign" as const,
				signedAt: null,
			},
		]
		const result = planPreSignedChecklistSigners({
			selectedEmails: ["luketest01@yopmail.com"],
			uploadParties: parties,
			presignedViewers: [
				{ firstName: "zcxzcxzcx", lastName: ".", email: "clienttestaccount@yopmail.com" },
			],
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.plan.primaryPrincipal).toEqual({
			firstName: "rfqwedasd",
			lastName: "ntjyukhjk",
			email: "luketest01@yopmail.com",
		})
		expect(result.plan.additionalPrincipals).toEqual([])
		expect(result.plan.witnesses).toEqual([])
		expect(result.plan.viewers).toEqual([
			{ firstName: "zcxzcxzcx", lastName: ".", email: "clienttestaccount@yopmail.com" },
		])
		expect(result.plan.primaryPrincipal?.email).not.toEqual("chano@example.com")

		const guests = [
			{ email: "luketest01@yopmail.com", role: "principal" as const, signedAt: null },
			{
				email: "clienttestaccount@yopmail.com",
				role: "principal" as const,
				signedAt: new Date("2026-11-01"),
			},
		]
		const partitioned = partitionQuicksignPlotGuests(guests, true)
		expect(partitioned.signers.map(row => row.email)).toEqual(["luketest01@yopmail.com"])
		expect(partitioned.viewers.map(row => row.email)).toEqual(["clienttestaccount@yopmail.com"])
		expect([...partitioned.signers, ...partitioned.viewers].map(row => row.email)).not.toContain(
			"chano@example.com"
		)
		expect(
			plotSyncDoconchainRoleForGuest({
				preSignedEnpOnly: true,
				signedAt: null,
				role: "principal",
			})
		).toBe("Signer")
	})

	it("resyncs the QuickSign original only when the linked review file hash diverges", () => {
		expect(
			shouldResyncQuicksignOriginalFromReview({
				reviewSha256: "aaa",
				qsOriginalSha256: "aaa",
			})
		).toBe(false)
		expect(
			shouldResyncQuicksignOriginalFromReview({
				reviewSha256: "aaa",
				qsOriginalSha256: "bbb",
			})
		).toBe(true)
		expect(
			shouldResyncQuicksignOriginalFromReview({
				reviewSha256: "aaa",
				qsOriginalSha256: null,
			})
		).toBe(false)
	})

	it("uses the same confirm-then-plot message as meeting plot", () => {
		expect(CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE).toBe(
			"Add or confirm signers first, then plot signature fields."
		)
	})

	it("splits a single display name when first/last are missing", () => {
		expect(splitSignerName({ name: "chano montesor" })).toEqual({
			firstName: "chano",
			lastName: "montesor",
		})
	})
})

describe("ien prepare signer wiring in quicksign.service.ts", () => {
	const source = readFileSync(join(__dirname, "..", "quicksign.service.ts"), "utf8")

	it("saves checklist signers on pre_signed projects without a principal row and stamps confirm", () => {
		expect(source).toContain("planPreSignedChecklistSigners")
		expect(source).toContain("signersConfirmedAt")
		expect(source).toContain("shouldGateQuicksignGeneratePlotLink")
		expect(source).toContain("CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE")
		expect(source).toContain("normalizeSessionSignerRolesForSigningMode")
		expect(source).toContain("presignedViewers")
		expect(source).toContain("planned.plan.viewers")
		expect(source).toContain("plotSyncGuestSignersFromQuicksignRows")
		expect(source).toContain("partitionQuicksignPlotGuests")
		expect(source).toContain("shouldResyncQuicksignOriginalFromReview")
		expect(source).toContain("checklistSignerParticipationRole")
		expect(source).toContain("skipPreSignedBookingClientFallback")
	})

	it("does not gate live IEN generatePlotLink on signersConfirmedAt", () => {
		expect(source).toContain("shouldGateQuicksignGeneratePlotLink({")
		expect(source).toContain("signingMode: row.signingMode")
		expect(source).not.toContain("if (!isPreSigned && !row.signersConfirmedAt)")
	})
})
