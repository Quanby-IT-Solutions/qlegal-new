import { describe, expect, it } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import {
	buildClientTransactionRows,
	clientStatusFromCtcStage,
	isSyntheticClientTransactionTitle,
	clientStatusFromAppointment,
	clientTransactionsLocation,
	clientTransactionsSearch,
	clientTransactionTypeLabel,
	filterClientTransactionRows,
	guestInviteJoinHref,
	isClientEndedAppointmentComplete,
} from "./client-transaction-rows"

function appointment(
	overrides: Partial<Appointment> & Pick<Appointment, "id" | "status" | "sessionMode">
): Appointment {
	return {
		title: "Deed of Sale",
		enpName: "Atty. Maria Santos",
		scheduledAt: "2026-10-21T02:00:00.000Z",
		appointmentPurpose: "notarization",
		notarizationType: "acknowledgment",
		quoteTotalPhp: 600,
		notes: null,
		description: null,
		quoteNotes: null,
		...overrides,
	} as Appointment
}

function upload(
	overrides: Partial<DocumentReviewRequest> & Pick<DocumentReviewRequest, "id" | "status">
): DocumentReviewRequest {
	return {
		title: "Affidavit of Loss",
		enpName: "Atty. Juan Dela Cruz",
		sessionMode: "in_person",
		appointmentPurpose: "notarization",
		notarizationType: "jurat",
		quoteTotalPhp: null,
		quoteFeePhp: 350,
		quoteScheduledAt: null,
		quoteNotes: null,
		note: null,
		approvedAppointmentId: null,
		quoteAppointmentId: null,
		childAppointmentIds: [],
		proposedSlots: [],
		createdAt: new Date("2026-10-10T03:00:00.000Z"),
		...overrides,
	} as DocumentReviewRequest
}

describe("buildClientTransactionRows", () => {
	it("hides narrow cto audit titles without matching ordinary documents", () => {
		expect(isSyntheticClientTransactionTitle("cto_ai_agent_sig_c3")).toBe(true)
		expect(isSyntheticClientTransactionTitle("Affidavit of Loss")).toBe(false)
		expect(isSyntheticClientTransactionTitle("cto agent")).toBe(false)
		const rows = buildClientTransactionRows(
			[
				appointment({
					id: "apt-test",
					status: "confirmed",
					sessionMode: "remote",
					title: "cto_ai_agent_sig_c3",
				}),
			],
			[upload({ id: "up-real", title: "Deed of Sale" })]
		)
		expect(rows.map(row => row.title)).toEqual(["Deed of Sale"])
	})

	it("labels an ended REN without finished notarization as session ended", () => {
		const [row] = buildClientTransactionRows(
			[appointment({ id: "apt-1026001", status: "ended", sessionMode: "remote" })],
			[]
		)
		expect(row?.kind).toBe("ren")
		expect(row?.status).toBe("incomplete")
		expect(row?.amountPhp).toBe(600)
		expect(row?.reference).toBe("REF-026001")
	})

	it("marks guest-invite appointments so the list can show Invited to sign", () => {
		const [row] = buildClientTransactionRows(
			[
				appointment({
					id: "apt-invite-1",
					status: "confirmed",
					sessionMode: "remote",
					viewerIsGuestInvitee: true,
					viewerInviteRole: "witness",
					viewerAppearanceMode: "remote",
				}),
			],
			[]
		)
		expect(row?.viewerIsGuestInvitee).toBe(true)
		expect(row?.viewerInviteRole).toBe("witness")
	})

	it("labels an ended REN as completed only after ENB signing finishes", () => {
		const [row] = buildClientTransactionRows(
			[
				appointment({
					id: "apt-1026002",
					status: "ended",
					sessionMode: "remote",
					enbSigningStatus: "completed",
				}),
			],
			[]
		)
		expect(row?.status).toBe("completed")
	})

	it("labels an ended REN as completed when the linked upload is notarization-complete", () => {
		const [row] = buildClientTransactionRows(
			[appointment({ id: "apt-1026003", status: "ended", sessionMode: "remote" })],
			[
				upload({
					id: "up-complete",
					status: "approved",
					approvedAppointmentId: "apt-1026003",
					notarizationComplete: true,
				}),
			]
		)
		expect(row?.status).toBe("completed")
	})

	it("still treats an ended consultation as completed", () => {
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "con-ended",
					status: "ended",
					sessionMode: "remote",
					appointmentPurpose: "consultation",
				})
			)
		).toBe("completed")
	})

	it("shares the ended-complete predicate with next-step guidance", () => {
		expect(
			isClientEndedAppointmentComplete(
				appointment({ id: "apt-incomplete", status: "ended", sessionMode: "remote" })
			)
		).toBe(false)
		expect(
			isClientEndedAppointmentComplete(
				appointment({
					id: "apt-enb",
					status: "ended",
					sessionMode: "remote",
					enbSigningStatus: "completed",
				})
			)
		).toBe(true)
		expect(
			isClientEndedAppointmentComplete(
				appointment({ id: "apt-upload", status: "ended", sessionMode: "remote" }),
				{ notarizationComplete: true }
			)
		).toBe(true)
	})

	it("keeps an in-person confirmed booking as a scheduled notarization", () => {
		const [row] = buildClientTransactionRows(
			[appointment({ id: "apt-1", status: "confirmed", sessionMode: "in_person" })],
			[]
		)
		expect(row?.kind).toBe("notarization")
		expect(row?.status).toBe("scheduled")
	})

	it("keeps confirmed/in_session IEN as scheduled until the appointment ends via Done", () => {
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "apt-ien-enb",
					status: "confirmed",
					sessionMode: "in_person",
					enbSigningStatus: "completed",
				})
			)
		).toBe("scheduled")
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "apt-ien-session-enb",
					status: "in_session",
					sessionMode: "in_person",
					enbSigningStatus: "completed",
				})
			)
		).toBe("in_session")
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "apt-ien-ended-enb",
					status: "ended",
					sessionMode: "in_person",
					enbSigningStatus: "completed",
				})
			)
		).toBe("completed")
	})

	it("labels a confirmed booking as rescheduled until the new start window opens", () => {
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "apt-rescheduled",
					status: "confirmed",
					sessionMode: "remote",
					rescheduledAt: "2026-11-11T10:00:00.000Z",
					canStart: false,
				})
			)
		).toBe("rescheduled")
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "apt-rescheduled-open",
					status: "confirmed",
					sessionMode: "remote",
					rescheduledAt: "2026-11-11T10:00:00.000Z",
					canStart: true,
				})
			)
		).toBe("scheduled")
		expect(
			clientStatusFromAppointment(
				appointment({
					id: "apt-live-again",
					status: "in_session",
					sessionMode: "remote",
					rescheduledAt: "2026-11-11T10:00:00.000Z",
					canStart: false,
				})
			)
		).toBe("in_session")
	})

	it("does not duplicate an upload that already became an appointment", () => {
		const rows = buildClientTransactionRows(
			[appointment({ id: "apt-1", status: "confirmed", sessionMode: "in_person" })],
			[upload({ id: "up-1", status: "approved", approvedAppointmentId: "apt-1" })]
		)
		expect(rows).toHaveLength(1)
		expect(rows[0]?.source).toBe("appointment")
	})

	it("keeps an approved upload when its appointment is missing from the fetched page", () => {
		// Staging shells and oldest-first pagination can omit the linked appointment; the
		// upload must still surface so the client's booking does not disappear from Transactions.
		const rows = buildClientTransactionRows(
			[],
			[upload({ id: "up-missing-apt", status: "approved", approvedAppointmentId: "apt-gone" })]
		)
		expect(rows).toHaveLength(1)
		expect(rows[0]?.source).toBe("upload")
		expect(rows[0]?.uploadId).toBe("up-missing-apt")
	})

	it("lists an upload that is still waiting on a quote without showing an estimated amount", () => {
		const [row] = buildClientTransactionRows(
			[],
			[
				upload({
					id: "up-9",
					status: "pending",
					appointmentPurpose: "consultation",
					sessionMode: "remote",
					quoteFeePhp: 50,
				}),
			]
		)
		expect(row?.kind).toBe("consultation")
		expect(row?.status).toBe("pending")
		expect(row?.amountPhp).toBeNull()
		expect(row?.uploadId).toBe("up-9")
	})

	it("shows the consultation amount only after the ENP finalizes the quote", () => {
		const [row] = buildClientTransactionRows(
			[],
			[
				upload({
					id: "up-quote",
					status: "quote_sent",
					appointmentPurpose: "consultation",
					sessionMode: "remote",
					quoteFeePhp: 50,
				}),
			]
		)
		expect(row?.kind).toBe("consultation")
		expect(row?.status).toBe("quote_sent")
		expect(row?.amountPhp).toBe(50)
	})
})

describe("Certified True Copy status (RON-128)", () => {
	const ctc = (stage: NonNullable<DocumentReviewRequest["ctc"]>["stage"]) => ({
		stage,
		referenceNo: "CTC-20261123-ABCDEF",
		registryActId: "act-1",
		supportingFiles: null,
	})

	it("maps every stage, and never shows a denial as Cancelled", () => {
		expect(clientStatusFromCtcStage("received")).toBe("ctc_received")
		expect(clientStatusFromCtcStage("under_review")).toBe("ctc_under_review")
		expect(clientStatusFromCtcStage("approved_awaiting_payment")).toBe("ctc_awaiting_payment")
		expect(clientStatusFromCtcStage("denied")).toBe("ctc_denied")
		expect(clientStatusFromCtcStage("paid_ready")).toBe("ctc_paid_ready")
		expect(clientStatusFromCtcStage("certified_released")).toBe("ctc_released")
		expect(clientStatusFromCtcStage("cancelled")).toBe("cancelled")
		const [denied] = buildClientTransactionRows(
			[],
			[upload({ id: "up-1", status: "rejected", ctc: ctc("denied") })]
		)
		expect(denied?.status).toBe("ctc_denied")
	})

	it("shows the CTC stage on the quote appointment row, not Scheduled", () => {
		const rows = buildClientTransactionRows(
			[appointment({ id: "apt-ctc", status: "confirmed", sessionMode: "in_person" })],
			[
				upload({
					id: "up-ctc",
					status: "approved",
					quoteAppointmentId: "apt-ctc",
					ctc: ctc("paid_ready"),
				}),
			]
		)
		expect(rows).toHaveLength(1)
		expect(rows[0]?.status).toBe("ctc_paid_ready")
	})
})

describe("guestInviteJoinHref", () => {
	it("sends remote invitees to the session lobby", () => {
		expect(
			guestInviteJoinHref(
				appointment({
					id: "apt-r1",
					status: "confirmed",
					sessionMode: "remote",
					viewerIsGuestInvitee: true,
					viewerInviteRole: "witness",
				})
			)
		).toBe("/appointments/apt-r1/lobby")
	})

	it("sends hybrid in-person invitees to IEN signing", () => {
		expect(
			guestInviteJoinHref(
				appointment({
					id: "apt-h1",
					status: "confirmed",
					sessionMode: "hybrid",
					viewerIsGuestInvitee: true,
					viewerInviteRole: "principal",
					viewerAppearanceMode: "in_person",
				})
			)
		).toBe("/appointments/apt-h1/ien-sign?role=principal")
	})

	it("returns null for the booking client", () => {
		expect(
			guestInviteJoinHref(
				appointment({ id: "apt-own", status: "confirmed", sessionMode: "remote" })
			)
		).toBeNull()
	})
})

describe("clientTransactionTypeLabel", () => {
	function labelFor(sessionMode: Appointment["sessionMode"], purpose = "notarization") {
		const [row] = buildClientTransactionRows(
			[
				appointment({
					id: `apt-${sessionMode}`,
					status: "confirmed",
					sessionMode,
					appointmentPurpose: purpose as Appointment["appointmentPurpose"],
				}),
			],
			[]
		)
		return row ? clientTransactionTypeLabel(row) : null
	}

	it("names the mode a notarization is attended in", () => {
		expect(labelFor("remote")).toBe("Notarization (REN)")
		expect(labelFor("in_person")).toBe("Notarization (IEN)")
		expect(labelFor("hybrid")).toBe("Notarization (Hybrid)")
	})

	it("leaves a remote consultation unqualified — every consultation is remote", () => {
		expect(labelFor("remote", "consultation")).toBe("Consultation")
	})

	it("still names the mode of a consultation that is not remote", () => {
		// Remote-only is a convention of the booking UI, not a constraint in the schema, so the
		// column must not swallow a consultation that arrives attended some other way.
		expect(labelFor("in_person", "consultation")).toBe("Consultation (IEN)")
	})

	it("falls back to the service alone when no mode was recorded", () => {
		expect(clientTransactionTypeLabel({ kind: "notarization", sessionMode: null })).toBe(
			"Notarization"
		)
		expect(clientTransactionTypeLabel({ kind: "consultation", sessionMode: null })).toBe(
			"Consultation"
		)
	})
})

describe("filterClientTransactionRows", () => {
	const rows = buildClientTransactionRows(
		[
			appointment({ id: "ren-1", status: "ended", sessionMode: "remote", title: "Deed of Sale" }),
			appointment({
				id: "con-1",
				status: "ended",
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				title: "Legal Consultation",
				enpName: "Atty. Juan Dela Cruz",
			}),
		],
		[]
	)

	it("keeps only the selected service tab", () => {
		const filtered = filterClientTransactionRows(rows, {
			tab: "consultation",
			status: "all",
			date: "all",
			documentType: "all",
			sessionMode: "all",
			query: "",
			now: new Date("2026-10-25T04:00:00.000Z"),
		})
		expect(filtered.map(row => row.title)).toEqual(["Legal Consultation"])
	})

	it("keeps remote notarizations under the Notarizations tab", () => {
		const filtered = filterClientTransactionRows(rows, {
			tab: "notarization",
			status: "all",
			date: "all",
			documentType: "all",
			sessionMode: "all",
			query: "",
			now: new Date("2026-10-25T04:00:00.000Z"),
		})
		// `ren` is a mode of notarization, not a service of its own — comparing it against the
		// tab name dropped every remote booking from the tab it belongs to.
		expect(filtered.map(row => row.id)).toEqual(["ren-1"])
	})

	it("keeps only the rows attended the chosen way", () => {
		const modes = buildClientTransactionRows(
			[
				appointment({ id: "ren-2", status: "confirmed", sessionMode: "remote", title: "Remote" }),
				appointment({
					id: "ien-2",
					status: "confirmed",
					sessionMode: "in_person",
					title: "InPerson",
				}),
				appointment({ id: "hyb-2", status: "confirmed", sessionMode: "hybrid", title: "Hybrid" }),
			],
			[]
		)
		const pick = (sessionMode: "all" | "remote" | "in_person" | "hybrid") =>
			filterClientTransactionRows(modes, {
				tab: "all",
				status: "all",
				date: "all",
				documentType: "all",
				sessionMode,
				query: "",
				now: new Date("2026-10-25T04:00:00.000Z"),
			}).map(row => row.id)

		expect(pick("all")).toEqual(["ren-2", "ien-2", "hyb-2"])
		expect(pick("in_person")).toEqual(["ien-2"])
		expect(pick("hybrid")).toEqual(["hyb-2"])
	})

	it("answers only to All Modes when the mode was never recorded", () => {
		const unknown = buildClientTransactionRows(
			[appointment({ id: "none-1", status: "confirmed", sessionMode: null as never })],
			[]
		)
		const pick = (sessionMode: "all" | "remote" | "in_person" | "hybrid") =>
			filterClientTransactionRows(unknown, {
				tab: "all",
				status: "all",
				date: "all",
				documentType: "all",
				sessionMode,
				query: "",
				now: new Date("2026-10-25T04:00:00.000Z"),
			}).map(row => row.id)

		// An unknown mode must not be claimed as a specific one, or every mode filter would
		// quietly inherit the rows the data is silent about.
		expect(pick("all")).toEqual(["none-1"])
		expect(pick("remote")).toEqual([])
		expect(pick("in_person")).toEqual([])
	})

	it("matches a document name from the search box", () => {
		const filtered = filterClientTransactionRows(rows, {
			tab: "all",
			status: "all",
			date: "all",
			documentType: "all",
			sessionMode: "all",
			query: "deed",
			now: new Date("2026-10-25T04:00:00.000Z"),
		})
		expect(filtered.map(row => row.id)).toEqual(["ren-1"])
	})

	it("does not say a cancelled upload is still waiting for a notary", () => {
		const [cancelled] = buildClientTransactionRows(
			[],
			[upload({ id: "up-cancelled", status: "cancelled", enpName: "" })]
		)
		expect(cancelled?.status).toBe("cancelled")
		expect(cancelled?.enpName).toBe("Unassigned")

		const [pending] = buildClientTransactionRows(
			[],
			[upload({ id: "up-open", status: "open", enpName: "" })]
		)
		expect(pending?.enpName).toBe("Waiting for a notary")
	})
})

describe("clientTransactionsLocation", () => {
	it("opens the notarization tab from the old uploads link", () => {
		expect(clientTransactionsLocation(new URLSearchParams("tab=uploads"))).toMatchObject({
			tab: "notarization",
			view: "list",
		})
	})

	it("opens the lawyer and notary directories from their tabs", () => {
		expect(clientTransactionsLocation(new URLSearchParams("tab=find-lawyer"))).toMatchObject({
			tab: "find-lawyer",
		})
		expect(clientTransactionsLocation(new URLSearchParams("tab=find-notary"))).toMatchObject({
			tab: "find-notary",
		})
		expect(clientTransactionsSearch({ tab: "find-notary", view: "list" })).toBe("tab=find-notary")
	})

	it("opens All Transactions when an old REN tab link is used", () => {
		expect(
			clientTransactionsLocation(new URLSearchParams("service=ren&view=calendar"))
		).toMatchObject({
			tab: "all",
			view: "calendar",
		})
	})
})
