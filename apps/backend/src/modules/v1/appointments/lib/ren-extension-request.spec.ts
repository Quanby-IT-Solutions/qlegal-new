import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	authorizeExtensionAction,
	CLIENT_EXTENSION_REQUEST_LIFECYCLE,
	confirmedExtensionAnnouncement,
	evaluateEnpFaultExtension,
	hasOpenUnpaidClientPaysExtensionWait,
	guestMeetingTimeBlockPayload,
	holdsSessionForEnpDecision,
	meetingTimeRecipientIds,
	offerUnfinishedDocumentExtendOrEnd,
	planClientExtensionRequest,
	planRejectClientExtension,
	planTimerZeroExtend,
	renSessionNotarizationComplete,
	SETTLED_CLIENT_APPROVAL_TIMING,
	unansweredRequestHoldsAutomaticEnd,
	type RenNotarizationDocument,
} from "./ren-extension-request"
import {
	REN_MEETING_EXTENSION_DECISION_MS,
	renExtensionAmountStillOwedPhp,
} from "./ren-meeting-extension"

const now = 1_700_000_000_000
const endsAt = now + 10 * 60_000

function faultInput(overrides: Partial<Parameters<typeof evaluateEnpFaultExtension>[0]> = {}) {
	return {
		reason: "Connection dropped on our side",
		idempotencyKey: "fault-key-1",
		appointmentPurpose: "notarization",
		sessionMode: "remote",
		inSession: true,
		meetingEndsAtMs: endsAt,
		nowMs: now,
		notarizationComplete: false,
		extensionAlreadyOpen: false,
		...overrides,
	}
}

function doc(
	fileObjectId: string,
	signatures: RenNotarizationDocument["signatures"]
): RenNotarizationDocument {
	return { fileObjectId, signatures }
}

const signed = (signerRole: "notary" | "principal" | "witness") => ({
	signerRole,
	status: "signed" as const,
})

describe("renSessionNotarizationComplete", () => {
	it("stays open when the session has no instruments", () => {
		expect(renSessionNotarizationComplete([])).toBe(false)
	})

	it("is complete when the only instrument has a signed notary and no unsigned rows", () => {
		expect(
			renSessionNotarizationComplete([doc("a", [signed("principal"), signed("notary")])])
		).toBe(true)
	})

	it("stays open when a second instrument has no signature rows", () => {
		expect(
			renSessionNotarizationComplete([
				doc("a", [signed("principal"), signed("notary")]),
				doc("b", []),
			])
		).toBe(false)
	})

	it("stays open when a second instrument is signed by the parties but not the notary", () => {
		expect(
			renSessionNotarizationComplete([
				doc("a", [signed("principal"), signed("notary")]),
				doc("b", [signed("principal"), { signerRole: "notary", status: "pending" }]),
			])
		).toBe(false)
	})

	it("stays open when parties are signed and the notary row was never created", () => {
		expect(
			renSessionNotarizationComplete([doc("a", [signed("principal"), signed("witness")])])
		).toBe(false)
	})

	it("is complete only after every instrument is notarized", () => {
		expect(
			renSessionNotarizationComplete([
				doc("a", [signed("principal"), signed("notary")]),
				doc("b", [signed("principal"), signed("witness"), signed("notary")]),
			])
		).toBe(true)
	})
})

describe("evaluateEnpFaultExtension", () => {
	it("grants with client ₱0, 1 Qredit, and no payment intent", () => {
		expect(evaluateEnpFaultExtension(faultInput())).toEqual({
			ok: true,
			clientPhp: 0,
			qredits: 1,
			extensionPhpMetadata: 0,
			setExtensionRequestedAt: false,
			createPaymentIntent: false,
			reason: "Connection dropped on our side",
			idempotencyKey: "fault-key-1",
		})
	})

	it("uses the same 1 Qredit and ₱0 client charge on a free quote", () => {
		const decision = evaluateEnpFaultExtension(faultInput())
		expect(decision.ok).toBe(true)
		if (decision.ok) {
			expect(decision.clientPhp).toBe(0)
			expect(decision.qredits).toBe(1)
		}
	})

	it("requires a reason", () => {
		expect(evaluateEnpFaultExtension(faultInput({ reason: "   " })).ok).toBe(false)
	})

	it("rejects consultation and in-person sessions", () => {
		const consultation = evaluateEnpFaultExtension(
			faultInput({ appointmentPurpose: "consultation" })
		)
		const inPerson = evaluateEnpFaultExtension(faultInput({ sessionMode: "in_person" }))
		expect(consultation.ok).toBe(false)
		expect(inPerson.ok).toBe(false)
		if (!consultation.ok) expect(consultation.code).toBe("not_ren")
		if (!inPerson.ok) expect(inPerson.code).toBe("in_person")
	})

	it("stops once every instrument is notarized", () => {
		const decision = evaluateEnpFaultExtension(faultInput({ notarizationComplete: true }))
		expect(decision.ok).toBe(false)
		if (!decision.ok) expect(decision.code).toBe("notarization_complete")
	})

	it("allows a Client-pays → ENP-covers switch after notarization is complete", () => {
		const decision = evaluateEnpFaultExtension(
			faultInput({
				notarizationComplete: true,
				allowWhenNotarizationComplete: true,
			})
		)
		expect(decision.ok).toBe(true)
	})

	it("refuses a second open extension", () => {
		const decision = evaluateEnpFaultExtension(faultInput({ extensionAlreadyOpen: true }))
		expect(decision.ok).toBe(false)
		if (!decision.ok) expect(decision.code).toBe("extension_already_open")
	})

	it("keeps the offer open after the cron auto-end grace has passed", () => {
		expect(
			evaluateEnpFaultExtension(
				faultInput({
					meetingEndsAtMs: now - REN_MEETING_EXTENSION_DECISION_MS - 1,
				})
			).ok
		).toBe(true)
	})

	it("still allows the grant while time remains on the block", () => {
		expect(
			evaluateEnpFaultExtension(
				faultInput({ meetingEndsAtMs: now - REN_MEETING_EXTENSION_DECISION_MS + 1_000 })
			).ok
		).toBe(true)
	})

	it("refuses when the meeting has no end time set", () => {
		const closed = evaluateEnpFaultExtension(faultInput({ meetingEndsAtMs: null }))
		expect(closed.ok).toBe(false)
		if (!closed.ok) expect(closed.code).toBe("offer_closed")
	})
})

describe("hasOpenUnpaidClientPaysExtensionWait", () => {
	it("is open when the room wait flag is set", () => {
		expect(
			hasOpenUnpaidClientPaysExtensionWait({
				extensionRequestedAt: new Date(),
				unpaidApprovedRequest: false,
			})
		).toBe(true)
	})

	it("is open for an approved unpaid client_request without a room flag", () => {
		expect(
			hasOpenUnpaidClientPaysExtensionWait({
				extensionRequestedAt: null,
				unpaidApprovedRequest: true,
			})
		).toBe(true)
	})

	it("is closed when neither wait signal is present", () => {
		expect(
			hasOpenUnpaidClientPaysExtensionWait({
				extensionRequestedAt: null,
				unpaidApprovedRequest: false,
			})
		).toBe(false)
	})
})

describe("client extension request lifecycle", () => {
	const request = {
		isConsultation: false,
		sessionMode: "remote" as const,
		inSession: true,
		notarizationComplete: false,
		idempotencyKey: "request-key-1",
	}

	it("holds the automatic end and the room with no expiry", () => {
		expect(CLIENT_EXTENSION_REQUEST_LIFECYCLE).toEqual({
			expiry: "none",
			unansweredRequestHoldsAutomaticEnd: true,
			unansweredRequestKeepsRoomJoinable: true,
		})
		expect(
			holdsSessionForEnpDecision({
				extensionPaymentWait: false,
				unansweredClientRequest: true,
			})
		).toBe(true)
		expect(
			holdsSessionForEnpDecision({
				extensionPaymentWait: false,
				unansweredClientRequest: false,
			})
		).toBe(false)
	})

	it("creates a request with no fee, no Qredit, and no time", () => {
		expect(planClientExtensionRequest(request)).toEqual({
			ok: true,
			clientPhp: 0,
			qredits: 0,
			grantsTime: false,
			setsPaymentWait: false,
		})
		expect(planRejectClientExtension()).toEqual({ grantsTime: false, clientPhp: 0, qredits: 0 })
	})

	it("refuses consultation clients from requesting an extension", () => {
		expect(planClientExtensionRequest({ ...request, isConsultation: true })).toEqual({
			ok: false,
			code: "consultation",
		})
	})

	it("refuses a request once every document is notarized", () => {
		expect(planClientExtensionRequest({ ...request, notarizationComplete: true }).ok).toBe(false)
	})

	it("records the settled approval timing", () => {
		expect(SETTLED_CLIENT_APPROVAL_TIMING.positiveQuote).toBe(
			"after_approval_client_pays_and_proof_confirmed_then_add_time_and_debit_1_qredit"
		)
		expect(SETTLED_CLIENT_APPROVAL_TIMING.freeQuote).toBe(
			"grant_immediately_client_php_0_debit_1_qredit"
		)
	})
})

describe("unfinished document Extend or End", () => {
	const open = {
		inSession: true,
		isConsultation: false,
		timerReachedZero: true,
		hasPendingClientRequest: true,
		notarizationComplete: false,
	}

	it("offers the choice only while a document is still unfinished", () => {
		expect(offerUnfinishedDocumentExtendOrEnd(open)).toBe(true)
		expect(offerUnfinishedDocumentExtendOrEnd({ ...open, notarizationComplete: true })).toBe(false)
	})

	it("does not offer the choice before zero, without a request, or after the session", () => {
		expect(offerUnfinishedDocumentExtendOrEnd({ ...open, timerReachedZero: false })).toBe(false)
		expect(offerUnfinishedDocumentExtendOrEnd({ ...open, hasPendingClientRequest: false })).toBe(
			false
		)
		expect(offerUnfinishedDocumentExtendOrEnd({ ...open, inSession: false })).toBe(false)
	})

	it("does not offer the choice for consultations", () => {
		expect(offerUnfinishedDocumentExtendOrEnd({ ...open, isConsultation: true })).toBe(false)
	})

	it("does not re-offer Extend once payment wait is already open", () => {
		expect(offerUnfinishedDocumentExtendOrEnd({ ...open, extensionPaymentWaitOpen: true })).toBe(
			false
		)
	})

	it("waits for client payment on a positive quote and grants a free quote immediately", () => {
		expect(planTimerZeroExtend(50)).toEqual({
			ok: true,
			clientPhp: 50,
			moveClockNow: false,
			debitQreditNow: false,
			usesExistingPaymentWait: true,
		})
		expect(planTimerZeroExtend(0)).toMatchObject({
			clientPhp: 0,
			qredits: 1,
			moveClockNow: true,
			debitQreditNow: true,
			usesExistingPaymentWait: false,
		})
	})

	it("keeps an unanswered client request out of the automatic end; join stays open past booked time", () => {
		expect(
			holdsSessionForEnpDecision({
				extensionPaymentWait: false,
				unansweredClientRequest: true,
			})
		).toBe(true)
		const appointments = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
		const list = appointments.slice(
			appointments.indexOf("async listMeetingsPastTimeLimit"),
			appointments.indexOf("async endMeetingAtTimeLimit")
		)
		expect(list).toContain("isNull(sessionRooms.extensionRequestedAt)")
		expect(list).toContain("meetingExtensionRequests.status")
		expect(list).toContain('"pending"')
		expect(list).toContain('enbSigningStatus === "completed"')
		expect(list).toContain('"consultation"')
		const end = appointments.slice(
			appointments.indexOf("async endMeetingAtTimeLimit"),
			appointments.indexOf("Finished remote sessions")
		)
		expect(end).toContain(
			"if (pendingDecision && !(await this.sessionDocumentsNotarized(appointmentId))) return"
		)
		expect(end).toContain("assertReadyToEndSession")
		expect(end).toContain('"consultation"')
		expect(end).toMatch(/isConsultation[\s\S]*assertReadyToEndSession\(appointmentId\)/)

		const sessions = readFileSync(join(__dirname, "../../sessions/sessions.service.ts"), "utf8")
		const mint = sessions.slice(
			sessions.indexOf("private async mintJoinPayload"),
			sessions.indexOf("private buildGuestMeetingUrl")
		)
		expect(mint).toContain("assertCanMintLiveKitToken")
		expect(mint).not.toContain("holdsSessionForEnpDecision")
		expect(mint).not.toContain("REN_MEETING_EXTENSION_DECISION_MS")
		expect(mint).not.toContain("booked time is up")
	})
})

describe("confirmed extension notice", () => {
	it("tells every party the added minutes and the payer, and skips retries", () => {
		expect(
			confirmedExtensionAnnouncement({
				blocksJustCharged: 1,
				payer: "client",
				addedMinutes: 30,
				clientFeePhp: 50,
			})
		).toMatchObject({ emit: true, message: "Added 30 minutes. The client pays ₱50." })
		expect(
			confirmedExtensionAnnouncement({
				blocksJustCharged: 1,
				payer: "enp",
				addedMinutes: 30,
				clientFeePhp: 0,
			}).emit
				? confirmedExtensionAnnouncement({
						blocksJustCharged: 1,
						payer: "enp",
						addedMinutes: 30,
						clientFeePhp: 0,
					})
				: null
		).toMatchObject({
			message: "Added 30 minutes. The ENP covers this block. The client is not charged.",
		})
		expect(
			confirmedExtensionAnnouncement({
				blocksJustCharged: 1,
				replayed: true,
				payer: "enp",
				addedMinutes: 30,
				clientFeePhp: 0,
			})
		).toEqual({ emit: false })
		expect(
			confirmedExtensionAnnouncement({
				blocksJustCharged: 0,
				payer: "client",
				addedMinutes: 30,
				clientFeePhp: 50,
			})
		).toEqual({ emit: false })
	})

	it("keeps an earlier unpaid client extension when an ENP-fault block adds ₱0", () => {
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [
					{ atMs: 1, php: 50 },
					{ atMs: 2, php: 0 },
				],
				payments: [],
			})
		).toBe(50)
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [
					{ atMs: 1, php: 50 },
					{ atMs: 2, php: 0 },
				],
				payments: [{ atMs: 3, php: 50 }],
			})
		).toBe(0)
	})
})

describe("extension route authorization", () => {
	const ids = { userId: "guest", clientUserId: "client", enpUserId: "enp" }

	it("lets only the client request and only the ENP decide", () => {
		expect(authorizeExtensionAction({ ...ids, userId: "client", action: "request" }).ok).toBe(true)
		expect(authorizeExtensionAction({ ...ids, userId: "enp", action: "request" }).ok).toBe(false)
		expect(authorizeExtensionAction({ ...ids, userId: "guest", action: "request" }).ok).toBe(false)
		expect(authorizeExtensionAction({ ...ids, userId: "enp", action: "approve" }).ok).toBe(true)
		expect(authorizeExtensionAction({ ...ids, userId: "client", action: "reject" }).ok).toBe(false)
		expect(authorizeExtensionAction({ ...ids, userId: "enp", action: "enp_fault" }).ok).toBe(true)
		expect(authorizeExtensionAction({ ...ids, userId: "guest", action: "read" }).ok).toBe(false)
		expect(authorizeExtensionAction({ ...ids, userId: "client", action: "read" }).ok).toBe(true)
	})
})

describe("meetingTimeRecipientIds", () => {
	it("notifies the client, the ENP, and guests once each", () => {
		expect(meetingTimeRecipientIds("client", "enp", ["guest", "client", ""])).toEqual([
			"client",
			"enp",
			"guest",
		])
	})
})

describe("unanswered request hold after notarization", () => {
	it("holds only while a pending request still has unfinished documents", () => {
		expect(
			unansweredRequestHoldsAutomaticEnd({
				hasPendingClientRequest: true,
				notarizationComplete: false,
			})
		).toBe(true)
		expect(
			unansweredRequestHoldsAutomaticEnd({
				hasPendingClientRequest: true,
				notarizationComplete: true,
			})
		).toBe(false)
		expect(
			unansweredRequestHoldsAutomaticEnd({
				hasPendingClientRequest: false,
				notarizationComplete: false,
			})
		).toBe(false)
	})
})

describe("guest meeting-time payload", () => {
	const party = {
		sessionRoomId: "room",
		appointmentId: "appt",
		meetingEndsAt: "2026-11-07T12:00:00.000Z",
		timeBlocksCharged: 2,
		blocksJustCharged: 1,
		tokensCharged: 1,
		nextBlockWillChargeTokens: 1,
		message: "Added 30 minutes. The ENP covers this block. The client is not charged.",
		payer: "enp",
		addedMinutes: 30,
		clientFeePhp: 0,
		availableTokens: 4,
		tokenDebt: 2,
		reason: "connection dropped",
		faultReason: "connection dropped",
	}

	it("gives guests the minutes, the payer, and the timer without wallet or fee fields", () => {
		const guest = guestMeetingTimeBlockPayload(party)
		expect(guest).toEqual({
			sessionRoomId: "room",
			appointmentId: "appt",
			meetingEndsAt: "2026-11-07T12:00:00.000Z",
			timeBlocksCharged: 2,
			blocksJustCharged: 1,
			payer: "enp",
			addedMinutes: 30,
		})
		expect(guest).not.toHaveProperty("availableTokens")
		expect(guest).not.toHaveProperty("tokenDebt")
		expect(guest).not.toHaveProperty("clientFeePhp")
		expect(guest).not.toHaveProperty("message")
		expect(guest).not.toHaveProperty("reason")
		expect(guest).not.toHaveProperty("faultReason")
		expect(guest).not.toHaveProperty("tokensCharged")
	})
})
