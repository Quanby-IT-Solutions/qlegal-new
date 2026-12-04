import { describe, expect, it } from "vitest"

import {
	groupTransactionsByDay,
	isWaivedConsultationAppointment,
	matchesEnpTransactionsAppointment,
	matchesTransactionService,
	mergeAppointmentLists,
	monthGridDays,
	notarizationCompleteByAppointment,
	transactionCounterpart,
	transactionStatus,
	transactionViewDetailsDestination,
	uploadIdsByAppointment,
} from "./transaction-calendar"
import { transactionsLocationFromParams, transactionsSearch } from "./transactions-view"

describe("transactionStatus", () => {
	it("shows confirmed and live bookings as paid", () => {
		expect(transactionStatus({ status: "confirmed", rescheduledAt: null })).toBe("paid")
		expect(transactionStatus({ status: "in_session", rescheduledAt: null })).toBe("paid")
	})

	it("shows an ended session as paid until the work is finished, not Rescheduled", () => {
		expect(transactionStatus({ status: "ended", rescheduledAt: undefined })).toBe("paid")
		expect(
			transactionStatus({
				status: "ended",
				rescheduledAt: "2026-12-04T02:26:00Z",
				canStart: false,
				appointmentPurpose: "notarization",
				enbSigningStatus: "not_started",
			})
		).toBe("paid")
	})

	it("shows Completed once the session ended and the notarization is finished", () => {
		expect(
			transactionStatus(
				{
					status: "ended",
					rescheduledAt: "2026-12-04T02:26:00Z",
					canStart: false,
					appointmentPurpose: "notarization",
					enbSigningStatus: "not_started",
				},
				{ notarizationComplete: true }
			)
		).toBe("completed")
		expect(
			transactionStatus({
				status: "ended",
				rescheduledAt: null,
				appointmentPurpose: "notarization",
				enbSigningStatus: "completed",
			})
		).toBe("completed")
		expect(
			transactionStatus({
				status: "ended",
				rescheduledAt: null,
				appointmentPurpose: "consultation",
				enbSigningStatus: "not_started",
			})
		).toBe("completed")
	})

	it("shows Rescheduled only while a confirmed booking is waiting on the new start window", () => {
		expect(
			transactionStatus({
				status: "confirmed",
				rescheduledAt: "2026-12-03T00:00:00Z",
				canStart: false,
			})
		).toBe("rescheduled")
		// A live or finished session that was moved earlier is not still "Rescheduled".
		expect(
			transactionStatus({
				status: "in_session",
				rescheduledAt: "2026-12-03T00:00:00Z",
				canStart: true,
			})
		).toBe("paid")
		expect(
			transactionStatus({
				status: "confirmed",
				rescheduledAt: "2026-12-03T00:00:00Z",
				canStart: true,
			})
		).toBe("paid")
	})

	it("shows waived confirmed bookings as free", () => {
		expect(
			transactionStatus({
				status: "confirmed",
				rescheduledAt: null,
				quotePaymentChannel: "waived",
				bookingPaymentMethod: "waived",
			})
		).toBe("free")
		expect(
			transactionStatus({
				status: "confirmed",
				rescheduledAt: null,
				bookingPaymentMethod: "waived",
			})
		).toBe("free")
		// An ended waived consultation is finished work, not a free upcoming slot.
		expect(
			transactionStatus({
				status: "ended",
				rescheduledAt: null,
				appointmentPurpose: "consultation",
				bookingPaymentMethod: "waived",
			})
		).toBe("completed")
		expect(
			transactionStatus({
				status: "confirmed",
				rescheduledAt: null,
				bookingPaymentMethod: "online",
			})
		).toBe("paid")
	})

	it("folds declined into cancelled and leaves unpaid bookings off the calendar", () => {
		expect(transactionStatus({ status: "declined", rescheduledAt: null })).toBe("cancelled")
		expect(transactionStatus({ status: "cancelled", rescheduledAt: "2026-10-10T00:00:00Z" })).toBe(
			"cancelled"
		)
		expect(transactionStatus({ status: "pending", rescheduledAt: null })).toBeNull()
		expect(transactionStatus({ status: "quote_sent", rescheduledAt: null })).toBeNull()
	})
})

describe("isWaivedConsultationAppointment", () => {
	it("matches consultation bookings with a waived fee", () => {
		expect(
			isWaivedConsultationAppointment({
				appointmentPurpose: "consultation",
				quotePaymentChannel: "waived",
				bookingPaymentMethod: "waived",
			})
		).toBe(true)
		expect(
			isWaivedConsultationAppointment({
				appointmentPurpose: "consultation",
				quotePaymentChannel: null,
				bookingPaymentMethod: "online",
			})
		).toBe(false)
		expect(
			isWaivedConsultationAppointment({
				appointmentPurpose: "notarization",
				quotePaymentChannel: "waived",
				bookingPaymentMethod: "waived",
			})
		).toBe(false)
	})
})

describe("matchesEnpTransactionsAppointment", () => {
	it("rejects waived consultations and keeps paid consultations", () => {
		expect(
			matchesEnpTransactionsAppointment(
				{
					appointmentPurpose: "consultation",
					quotePaymentChannel: "waived",
					bookingPaymentMethod: "waived",
				},
				"all"
			)
		).toBe(false)
		expect(
			matchesEnpTransactionsAppointment(
				{
					appointmentPurpose: "consultation",
					quotePaymentChannel: "paymongo",
					bookingPaymentMethod: "online",
				},
				"consultation"
			)
		).toBe(true)
		expect(
			matchesEnpTransactionsAppointment(
				{
					appointmentPurpose: "consultation",
					quotePaymentChannel: "paymongo",
					bookingPaymentMethod: "online",
				},
				"notarization"
			)
		).toBe(false)
	})
})

describe("matchesTransactionService", () => {
	it("splits notarizations from consultations", () => {
		expect(matchesTransactionService({ appointmentPurpose: "consultation" }, "consultation")).toBe(
			true
		)
		expect(matchesTransactionService({ appointmentPurpose: "notarization" }, "consultation")).toBe(
			false
		)
		expect(matchesTransactionService({ appointmentPurpose: "consultation" }, "all")).toBe(true)
	})
})

describe("notarizationCompleteByAppointment", () => {
	it("maps finished uploads to their approved appointment id", () => {
		const map = notarizationCompleteByAppointment([
			{ approvedAppointmentId: "apt-1", notarizationComplete: true },
			{ approvedAppointmentId: "apt-2", notarizationComplete: false },
			{ approvedAppointmentId: "  apt-3  ", notarizationComplete: true },
			{ approvedAppointmentId: null, notarizationComplete: true },
		])
		expect(map.get("apt-1")).toBe(true)
		expect(map.get("apt-2")).toBeUndefined()
		expect(map.get("apt-3")).toBe(true)
	})
})

describe("groupTransactionsByDay", () => {
	it("groups by local day, earliest first, and skips unpaid bookings", () => {
		const make = (id: string, scheduledAt: string, status: "confirmed" | "pending") =>
			({ id, scheduledAt, status, durationMinutes: 60, rescheduledAt: null }) as never
		const byDay = groupTransactionsByDay([
			make("late", new Date(2026, 9, 15, 14).toISOString(), "confirmed"),
			make("early", new Date(2026, 9, 15, 9).toISOString(), "confirmed"),
			make("unpaid", new Date(2026, 9, 15, 11).toISOString(), "pending"),
		])

		const day = byDay.get("2026-10-15") ?? []
		expect(day.map(t => t.appointment.id)).toEqual(["early", "late"])
		expect(day[0]!.end.getHours()).toBe(10)
	})

	it("labels a finished, previously rescheduled session as completed", () => {
		const start = new Date(2026, 11, 4, 10, 30).toISOString()
		const appointment = {
			id: "campaign-19",
			scheduledAt: start,
			status: "ended",
			durationMinutes: 30,
			rescheduledAt: "2026-12-04T02:26:00Z",
			canStart: false,
			appointmentPurpose: "notarization",
			enbSigningStatus: "not_started",
		} as never
		const paid = groupTransactionsByDay([appointment])
		expect(paid.get("2026-12-04")?.[0]?.status).toBe("paid")
		const done = groupTransactionsByDay([appointment], new Map([["campaign-19", true]]))
		expect(done.get("2026-12-04")?.[0]?.status).toBe("completed")
	})
})

describe("monthGridDays", () => {
	it("covers the month in whole Sunday-first weeks", () => {
		const days = monthGridDays(new Date(2026, 9, 1))
		expect(days.length % 7).toBe(0)
		expect(days[0]!.getDay()).toBe(0)
		expect(days[0]!.getDate()).toBe(27)
		expect(days.at(-1)!.getDate()).toBe(31)
	})
})

describe("transactionsLocationFromParams", () => {
	const read = (qs: string) => transactionsLocationFromParams(new URLSearchParams(qs))

	it("opens on the calendar for every service", () => {
		expect(read("")).toEqual({ service: "all", view: "calendar", directory: null })
	})

	it("sends the old tab links somewhere sensible", () => {
		expect(read("tab=uploads")).toMatchObject({ service: "notarization", view: "uploads" })
		expect(read("tab=consultations")).toMatchObject({ service: "consultation", view: "uploads" })
		expect(read("tab=find-lawyer")).toMatchObject({
			service: "consultation",
			directory: "lawyer",
		})
		expect(read("tab=find-notary")).toMatchObject({
			service: "notarization",
			directory: "notary",
		})
		expect(read("tab=appointments")).toMatchObject({ service: "all", view: "calendar" })
		expect(read("tab=ien-signing")).toMatchObject({ view: "signing" })
	})

	it("round-trips through the search string", () => {
		const qs = transactionsSearch({ service: "consultation", view: "list" })
		expect(read(qs)).toMatchObject({ service: "consultation", view: "list" })
		expect(transactionsSearch({ service: "all", view: "calendar" })).toBe("")
	})
})

describe("transactionCounterpart", () => {
	const booking = {
		enpId: "enp-1",
		enpName: "Atty. Reyes",
		clientName: "Bai Gon",
		appointmentPurpose: "notarization" as const,
	}

	it("names the client when the viewer is the notary, and the notary otherwise", () => {
		expect(transactionCounterpart(booking, "enp-1")).toEqual({ role: "Client", name: "Bai Gon" })
		expect(transactionCounterpart(booking, "someone-else")).toEqual({
			role: "Notary",
			name: "Atty. Reyes",
		})
		expect(
			transactionCounterpart({ ...booking, appointmentPurpose: "consultation" }, undefined).role
		).toBe("Lawyer")
	})
})

describe("mergeAppointmentLists", () => {
	it("keeps each booking once", () => {
		expect(mergeAppointmentLists([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }])).toEqual([
			{ id: "a" },
			{ id: "b" },
			{ id: "c" },
		])
	})
})

describe("uploadIdsByAppointment", () => {
	it("finds the upload behind a booking, its quote, or one of its split meetings", () => {
		const map = uploadIdsByAppointment([
			{
				id: "upload-1",
				approvedAppointmentId: "apt-1",
				quoteAppointmentId: "apt-1",
				childAppointmentIds: ["apt-1a", "apt-1b"],
			},
			{
				id: "upload-2",
				approvedAppointmentId: null,
				quoteAppointmentId: "apt-2",
				childAppointmentIds: [],
			},
		])
		expect(map.get("apt-1")).toBe("upload-1")
		expect(map.get("apt-1b")).toBe("upload-1")
		expect(map.get("apt-2")).toBe("upload-2")
		expect(map.get("direct-booking")).toBeUndefined()
	})
})

describe("transactionViewDetailsDestination", () => {
	const uploads = new Map([["apt-1", "upload-1"]])

	it("opens the ledger sheet for ended appointments even when an upload exists", () => {
		expect(transactionViewDetailsDestination({ id: "apt-1", status: "ended" }, uploads)).toEqual({
			kind: "sheet",
		})
	})

	it("opens the transaction's upload page for a client's ended appointment", () => {
		expect(
			transactionViewDetailsDestination({ id: "apt-1", status: "ended" }, uploads, {
				endedOpensPage: true,
			})
		).toEqual({ kind: "upload", uploadId: "upload-1" })
	})

	it("opens the booking's own page for a client's ended appointment without an upload", () => {
		expect(
			transactionViewDetailsDestination({ id: "direct", status: "ended" }, uploads, {
				endedOpensPage: true,
			})
		).toEqual({ kind: "appointment", appointmentId: "direct" })
	})

	it("keeps the sheet for an invited signer's ended appointment with no upload", () => {
		expect(
			transactionViewDetailsDestination(
				{ id: "direct", status: "ended", viewerIsGuestInvitee: true },
				uploads,
				{ endedOpensPage: true }
			)
		).toEqual({ kind: "sheet" })
	})

	it("opens the upload page for in-progress upload-linked bookings", () => {
		expect(
			transactionViewDetailsDestination({ id: "apt-1", status: "confirmed" }, uploads)
		).toEqual({ kind: "upload", uploadId: "upload-1" })
	})

	it("opens the ledger sheet when there is no linked upload", () => {
		expect(
			transactionViewDetailsDestination({ id: "direct", status: "confirmed" }, uploads)
		).toEqual({ kind: "sheet" })
	})

	it("opens the booking page for a confirmed appointment when opensPage is set", () => {
		expect(
			transactionViewDetailsDestination({ id: "direct", status: "confirmed" }, uploads, {
				opensPage: true,
			})
		).toEqual({ kind: "appointment", appointmentId: "direct" })
	})

	it("still prefers the upload page when opensPage is set", () => {
		expect(
			transactionViewDetailsDestination({ id: "apt-1", status: "confirmed" }, uploads, {
				opensPage: true,
			})
		).toEqual({ kind: "upload", uploadId: "upload-1" })
	})

	it("keeps the sheet for an invited signer even when opensPage is set", () => {
		expect(
			transactionViewDetailsDestination(
				{ id: "direct", status: "confirmed", viewerIsGuestInvitee: true },
				uploads,
				{ opensPage: true }
			)
		).toEqual({ kind: "sheet" })
	})
})
