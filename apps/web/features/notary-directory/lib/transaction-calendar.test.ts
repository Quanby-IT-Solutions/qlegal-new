import { describe, expect, it } from "vitest"

import {
	groupTransactionsByDay,
	isWaivedConsultationAppointment,
	matchesEnpTransactionsAppointment,
	matchesTransactionService,
	mergeAppointmentLists,
	monthGridDays,
	transactionCounterpart,
	transactionStatus,
	transactionViewDetailsDestination,
	uploadIdsByAppointment,
} from "./transaction-calendar"
import { transactionsLocationFromParams, transactionsSearch } from "./transactions-view"

describe("transactionStatus", () => {
	it("shows confirmed, live and finished bookings as paid until the notary moves them", () => {
		expect(transactionStatus({ status: "confirmed", rescheduledAt: null })).toBe("paid")
		expect(transactionStatus({ status: "ended", rescheduledAt: undefined })).toBe("paid")
		expect(transactionStatus({ status: "in_session", rescheduledAt: "2026-10-10T00:00:00Z" })).toBe(
			"rescheduled"
		)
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
				status: "ended",
				rescheduledAt: null,
				bookingPaymentMethod: "waived",
			})
		).toBe("free")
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
})
