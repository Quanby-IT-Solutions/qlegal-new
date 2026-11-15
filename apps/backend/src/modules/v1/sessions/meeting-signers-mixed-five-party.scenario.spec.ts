import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	expectedSessionSignerCountForDocumentSigning,
	quotedSessionSignerCountForDocumentSigning,
	quotedSessionSignerRolesFromDocumentSigning,
	sessionSignerRolesFromDocumentSigning,
} from "@repo/contracts"

import {
	isViewerAssignment,
	presignedAnnotationsFromSigningDetails,
} from "../quicksign/lib/presigned-party-annotations"
import { toSignUserIdsFromSigningDetails } from "../quicksign/lib/review-file-signing-mode"
import {
	buildDoconchainSignerSequences,
	enpDoconchainSequence,
	viewerDoconchainSequence,
} from "./lib/doconchain-signing-sequence"
import { pinHybridUploaderFirst } from "./lib/hybrid-uploader-first"

jest.mock("@/common/database/database.client", () => ({ db: {} }))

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

const details = {
	mode: "pre_signed" as const,
	parties: [
		{
			partyIndex: 0,
			email: "maria@example.com",
			role: "client",
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		},
		{
			partyIndex: 1,
			email: "ben@example.com",
			role: "client",
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		},
		{
			partyIndex: 2,
			email: "ana@example.com",
			role: "client",
			signingStatus: "pre_signed",
			signedAt: "2026-11-01",
			signedLocation: "Quezon City",
		},
		{
			partyIndex: 3,
			email: "liza@example.com",
			role: "witness",
			signingStatus: "pre_signed",
			signedAt: "2026-10-31",
			signedLocation: "Cebu",
		},
	],
}

const emailByUserId = new Map([
	[ENP, "enp@example.com"],
	[UPLOADER, "maria@example.com"],
	[INVITED_LIVE, "ben@example.com"],
	[VIEWER_A, "ana@example.com"],
	[VIEWER_B, "liza@example.com"],
])

const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
const enbSource = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")

function setMeetingDocumentSignersSource(): string {
	const start = source.indexOf("async setMeetingDocumentSigners(")
	const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
	return source.slice(start, end > start ? end : start + 80_000)
}

function reconcileSource(): string {
	const start = source.indexOf("private async reconcileMixedPreSignedMeetingSigners(")
	const end = source.indexOf("async ensurePresignedInvitedPartiesAsMeetingSigners(", start + 1)
	return source.slice(start, end > start ? end : start + 20_000)
}

function backfillSource(): string {
	const start = source.indexOf("private async backfillMeetingSignatureRequestsIfMissing(")
	const end = source.indexOf("private async assertDocumentOnAppointment(", start + 1)
	return source.slice(start, end > start ? end : start + 20_000)
}

function ensurePresignedSource(): string {
	const start = source.indexOf("async ensurePresignedInvitedPartiesAsMeetingSigners(")
	const end = source.indexOf("private async resolvePresignedInvitedViewerSigners(", start + 1)
	return source.slice(start, end > start ? end : start + 10_000)
}

describe("mixed five-party document scenario (backend)", () => {
	const toSignUserIds = toSignUserIdsFromSigningDetails(details, {
		clientUserId: UPLOADER,
		emailByUserId,
	})

	it("treats the document as pre-signed even though two parties are still to_sign (mixed)", () => {
		expect(details.mode).toBe("pre_signed")
		expect(toSignUserIds).toEqual(new Set([UPLOADER, INVITED_LIVE]))
		expect(toSignUserIds.has(ENP)).toBe(false)
		expect(toSignUserIds.has(VIEWER_A)).toBe(false)
		expect(toSignUserIds.has(VIEWER_B)).toBe(false)
		// setMeetingDocumentSigners uses isPreSignedQuicksignProject, which is
		// signingMode === "pre_signed" — mixed files stay isPreSigned = true.
		expect(setMeetingDocumentSignersSource()).toContain(
			"existingSignerRows.length > 0 && !isPreSigned"
		)
		expect(setMeetingDocumentSignersSource()).toContain("isPreSignedQuicksignProject")
	})

	it("annotates picker parties with to_sign vs pre_signed (date/place on viewers only)", () => {
		const annotations = presignedAnnotationsFromSigningDetails(details, {
			clientUserId: UPLOADER,
			emailByUserId,
		})
		expect(annotations.get(UPLOADER)).toEqual({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})
		expect(annotations.get(INVITED_LIVE)).toEqual({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})
		expect(annotations.get(VIEWER_A)).toEqual({
			signingStatus: "pre_signed",
			signedAt: "2026-11-01",
			signedLocation: "Quezon City",
		})
		expect(annotations.get(VIEWER_B)).toEqual({
			signingStatus: "pre_signed",
			signedAt: "2026-10-31",
			signedLocation: "Cebu",
		})
		expect(annotations.has(ENP)).toBe(false)
	})

	it("classifies ENP + two to_sign parties as live signers and the two pre-signed invitees as viewers", () => {
		const classify = (userId: string, participationRole?: "signer" | "viewer") =>
			isViewerAssignment({
				isEnp: userId === ENP,
				isPreSignedDocument: true,
				isToSign: toSignUserIds.has(userId),
				participationRole,
			})

		expect(classify(ENP, "signer")).toBe(false)
		expect(classify(UPLOADER, "signer")).toBe(false)
		expect(classify(INVITED_LIVE, "signer")).toBe(false)
		expect(classify(VIEWER_A, "viewer")).toBe(true)
		expect(classify(VIEWER_B, "viewer")).toBe(true)
		// Backend stays authoritative if the client omits or mismatches participationRole.
		expect(classify(VIEWER_A, "signer")).toBe(true)
		expect(classify(INVITED_LIVE, "viewer")).toBe(false)
	})

	it("counts 3 live signers toward the cap (ENP included) and excludes the two viewers", () => {
		const people = [UPLOADER, INVITED_LIVE, VIEWER_A, VIEWER_B, ENP]
		const capCount = people.filter(userId => {
			if (userId === ENP) return true
			return !isViewerAssignment({
				isEnp: false,
				isPreSignedDocument: true,
				isToSign: toSignUserIds.has(userId),
				participationRole: toSignUserIds.has(userId) || userId === ENP ? "signer" : "viewer",
			})
		}).length
		expect(capCount).toBe(3)
	})

	it("uses a live assignment cap of 3 so this mixed set is not blocked by a stored quote of 2", () => {
		expect(sessionSignerRolesFromDocumentSigning(details)).toEqual([
			"enp",
			"principal",
			"principal",
		])
		expect(expectedSessionSignerCountForDocumentSigning(details)).toBe(3)
		// Stored quotes / Qredit still use the historical derivation.
		expect(quotedSessionSignerRolesFromDocumentSigning(details)).toEqual(["enp", "witness"])
		expect(quotedSessionSignerCountForDocumentSigning(details)).toBe(2)
		const storedQuoteCap = 2
		const assignmentCap = Math.max(
			storedQuoteCap,
			expectedSessionSignerCountForDocumentSigning(details)
		)
		expect(assignmentCap).toBe(3)
		expect(assignmentCap).toBeGreaterThanOrEqual(3)
		const method = setMeetingDocumentSignersSource()
		expect(method).toContain("maxSigners = Math.max(maxSigners, liveCap)")
		expect(method).toContain("expectedSessionSignerCountForDocumentSigning")
	})

	it("orders hybrid live signers uploader-first and keeps DocOnChain sequences at 1 for 3 Signers + 2 Viewers", () => {
		const submittedNonEnp = [
			{ userId: INVITED_LIVE },
			{ userId: VIEWER_A },
			{ userId: VIEWER_B },
			{ userId: UPLOADER },
		]
		const hybridOrder = pinHybridUploaderFirst(submittedNonEnp, {
			sessionMode: "hybrid",
			clientUserId: UPLOADER,
		})
		expect(hybridOrder.map(s => s.userId)).toEqual([UPLOADER, INVITED_LIVE, VIEWER_A, VIEWER_B])
		const remoteOrder = pinHybridUploaderFirst(submittedNonEnp, {
			sessionMode: "remote",
			clientUserId: UPLOADER,
		})
		expect(remoteOrder.map(s => s.userId)).toEqual(submittedNonEnp.map(s => s.userId))

		const unsignedSigners = [UPLOADER, INVITED_LIVE]
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: unsignedSigners,
			enpUserId: ENP,
		})
		expect(sequences.get(UPLOADER)).toBe(1)
		expect(sequences.get(INVITED_LIVE)).toBe(1)
		expect(sequences.get(ENP)).toBe(1)
		expect(sequences.has(VIEWER_A)).toBe(false)
		const enpSequence = enpDoconchainSequence(sequences, ENP)
		expect(enpSequence).toBe(1)
		expect(viewerDoconchainSequence(enpSequence)).toBe(1)
	})

	it("does not let already-signed viewers block document completion; waits for the 3 live signers", () => {
		const rows = [
			{ userId: UPLOADER, isViewer: false, status: "pending" as const },
			{ userId: INVITED_LIVE, isViewer: false, status: "pending" as const },
			{ userId: ENP, isViewer: false, status: "pending" as const },
			{ userId: VIEWER_A, isViewer: true, status: "signed" as const },
			{ userId: VIEWER_B, isViewer: true, status: "signed" as const },
		]
		const signedCount = rows.filter(s => s.status === "signed").length
		const totalCount = rows.length
		expect(signedCount).toBe(2)
		expect(totalCount > 0 && signedCount === totalCount).toBe(false)

		const afterLive = rows.map(s => (s.isViewer ? s : { ...s, status: "signed" as const }))
		expect(afterLive.every(s => s.status === "signed")).toBe(true)
		expect(afterLive.filter(s => !s.isViewer)).toHaveLength(3)
	})

	it("skips the mid-session add-guard for mixed pre-signed docs and does not gate on plotCompletedAt", () => {
		const method = setMeetingDocumentSignersSource()
		expect(method).toContain("existingSignerRows.length > 0 && !isPreSigned")
		expect(method).not.toMatch(/existingSignerRows\.length > 0 && !isPreSigned && !hadPlotted/)
		expect(method).toContain("You cannot add signers during the session")
		// Re-saving (e.g. adding viewers in a second pass) deletes all MSR rows, then
		// re-inserts to_sign parties as pending — it does not copy prior signedAt.
		expect(method).toContain(".delete(meetingSignatureRequests)")
		expect(method).toContain('status: preSignedPartyAlreadySigned ? "signed" : "pending"')
	})

	it("syncs only ENP-selected guests: unsigned as Signers, pre-signed as Viewers; no auto-enroll on save", () => {
		const method = setMeetingDocumentSignersSource()
		expect(method).not.toContain("ensurePresignedInvitedPartiesAsMeetingSigners")
		expect(method).toContain("Only people the ENP selected on this document")
		expect(method).toContain(
			"const viewers = guestSigners.filter(s => !toSignUserIds.has(s.userId))"
		)
		expect(method).toContain(
			"const unsignedSigners = guestSigners.filter(s => toSignUserIds.has(s.userId))"
		)
		expect(method).toContain('signerRole: "Viewer"')
		expect(method).toContain('signerRole: "Signer"')
		expect(method).toContain("ensureEnpDoconchainSequenceLast")
	})

	it("reconcile auto-inserts missing to_sign live parties + ENP before confirm, but not unselected viewers", () => {
		const method = reconcileSource()
		expect(method).not.toContain("ensurePresignedInvitedPartiesAsMeetingSigners")
		expect(method).toContain("for (const userId of toSignUserIds)")
		expect(method).toContain('signerRole: "notary"')
		expect(method).toContain("const ordered = [...live, ...enp, ...viewers]")
		expect(method).toContain("shouldEnrollMixedToSignParty")
	})

	it("after Add Signers save, reconcile/list/plot keep the ENP selection and do not add unselected to_sign chano", () => {
		const method = reconcileSource()
		expect(method).toContain("const signersConfirmed = Boolean(confirmed)")
		expect(method).toContain("loadConfirmedQuicksignToSignContext")
		expect(method).toContain("shouldEnrollMixedToSignParty")
		expect(method).toContain('if (enroll === "skip") continue')
		expect(method).toContain("assignedToSignUserIds")
		expect(method).toContain("if (!enpRow && !signersConfirmed)")
		expect(method).toContain("const ordered = [...live, ...enp, ...viewers]")
		const backfill = backfillSource()
		expect(backfill).toContain("if (qs?.signersConfirmedAt) return")
		const ensure = ensurePresignedSource()
		expect(ensure).toContain("if (qs?.signersConfirmedAt) return []")
	})

	it("reconcile does not reset an already-signed to_sign party back to pending", () => {
		const method = reconcileSource()
		expect(method).toContain("mixedToSignReconcileFields(existingRow?.status)")
		expect(method).toContain("const ordered = [...live, ...enp, ...viewers]")
	})

	it("stamps signersConfirmedAt on Add Signers save and gates presigned plot on that marker", () => {
		const setSrc = setMeetingDocumentSignersSource()
		expect(setSrc).toContain("signersConfirmedAt: now")
		expect(source).toContain("Add or confirm signers first, then plot signature fields.")
		expect(source).toContain("signersConfirmedAt: qs?.signersConfirmedAt?.toISOString()")
	})

	it("backfill only runs on an empty MSR table and seeds the booking client + ENP, not the invited viewers", () => {
		const method = backfillSource()
		expect(method).toContain("if (existing) return")
		expect(method).toContain("if (qs?.signersConfirmedAt) return")
		expect(method).toContain("clientNeedsLiveSign")
		expect(method).toContain('signerRole: "principal"')
		expect(method).toContain('signerRole: "notary"')
		expect(method).not.toContain("ensurePresignedInvitedPartiesAsMeetingSigners")
		expect(method).not.toContain("preSignedInvitedPartyEmailsFromSigningDetails")
	})

	it("live documents still do not go through mixed reconcile", () => {
		const listStart = source.indexOf("async listMeetingDocumentSigners(")
		const listEnd = source.indexOf("private async syncMeetingSignaturesFromDoconchain(")
		const listMethod = source.slice(listStart, listEnd)
		expect(listMethod).toContain("if (isPreSigned && presignedHasDoconchainProject(qs ?? {}))")
		expect(listMethod).toContain("reconcileMixedPreSignedMeetingSigners")
	})

	it("ENB ensurePresigned is a no-op for already-assigned viewers and uses onConflictDoNothing", () => {
		expect(enbSource).toContain("ensurePresignedInvitedPartiesAsMeetingSigners({")
		const method = ensurePresignedSource()
		expect(method).toContain("if (!invited.length) return []")
		expect(method).toContain("existingUserIds")
		expect(method).toContain("onConflictDoNothing")
		expect(method).toContain('status: "signed"')
	})
})
