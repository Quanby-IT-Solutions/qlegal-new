import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import {
	buildEnpCalendarEntries,
	enpAppointmentsCalendarDetailsHref,
	enpCalendarSource,
	keepOnEnpAppointmentsCalendar,
} from "./enp-shared-calendar"

function appointment(
	overrides: Partial<Appointment> & Pick<Appointment, "id" | "enpId">
): Appointment {
	return {
		clientId: "client-1",
		clientName: "Client",
		enpName: "Notary",
		title: overrides.title ?? overrides.id,
		description: null,
		status: "confirmed",
		scheduledAt: "2026-10-25T02:00:00.000Z",
		durationMinutes: 30,
		location: null,
		isVirtual: true,
		meetingUrl: null,
		notes: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		...overrides,
	} as Appointment
}

describe("enp shared calendar", () => {
	it("marks a booking as scheduled when the viewer is the notary", () => {
		expect(enpCalendarSource(appointment({ id: "a", enpId: "enp-1" }), "enp-1")).toBe("scheduled")
	})

	it("marks a booking as uploaded when another notary will conduct it", () => {
		expect(enpCalendarSource(appointment({ id: "a", enpId: "other-enp" }), "enp-1")).toBe(
			"uploaded"
		)
	})

	it("keeps one row per booking and classifies each side", () => {
		const scheduled = appointment({
			id: "scheduled",
			enpId: "enp-1",
			title: "Client deed",
			scheduledAt: "2026-10-25T02:00:00.000Z",
		})
		const uploaded = appointment({
			id: "uploaded",
			enpId: "other-enp",
			clientId: "enp-1",
			title: "My affidavit",
			scheduledAt: "2026-10-25T06:00:00.000Z",
		})
		const duplicate = appointment({
			id: "scheduled",
			enpId: "enp-1",
			title: "Duplicate",
			scheduledAt: "2026-10-25T02:00:00.000Z",
		})

		const entries = buildEnpCalendarEntries([scheduled], [uploaded, duplicate], "enp-1")

		expect(
			entries.map(entry => [entry.appointment.id, entry.source, entry.appointment.title])
		).toEqual([
			["scheduled", "scheduled", "Client deed"],
			["uploaded", "uploaded", "My affidavit"],
		])
	})

	it("keeps consultation quote holds and drops notarization checkout shells", () => {
		expect(
			keepOnEnpAppointmentsCalendar({
				status: "quote_sent",
				appointmentPurpose: "consultation",
			})
		).toBe(true)
		expect(
			keepOnEnpAppointmentsCalendar({
				status: "quote_sent",
				appointmentPurpose: "notarization",
			})
		).toBe(false)
		expect(
			keepOnEnpAppointmentsCalendar({
				status: "confirmed",
				appointmentPurpose: "notarization",
			})
		).toBe(true)
	})

	it("places a booked consultation on the calendar day of its schedule", () => {
		const consultation = appointment({
			id: "consult-1",
			enpId: "enp-1",
			title: "Legal consult",
			appointmentPurpose: "consultation",
			status: "quote_sent",
			scheduledAt: "2026-11-25T02:00:00.000Z",
		})

		const entries = buildEnpCalendarEntries([consultation], [], "enp-1")

		expect(entries).toHaveLength(1)
		expect(entries[0]?.appointment.id).toBe("consult-1")
		expect(entries[0]?.start.toISOString()).toBe("2026-11-25T02:00:00.000Z")
	})
})

describe("enpAppointmentsCalendarDetailsHref", () => {
	const uploads = new Map([["upload-apt", "upload-1"]])

	it("opens the appointment page for sessions the ENP conducts", () => {
		expect(
			enpAppointmentsCalendarDetailsHref({ id: "upload-apt", status: "ended" }, "scheduled", uploads)
		).toBe("/appointments/upload-apt")
	})

	it("opens the document-review page for uploads with a linked request", () => {
		expect(
			enpAppointmentsCalendarDetailsHref(
				{ id: "upload-apt", status: "confirmed" },
				"uploaded",
				uploads
			)
		).toBe("/upload-document/upload-1")
	})

	it("falls back to the appointment page when an upload has no linked request", () => {
		expect(
			enpAppointmentsCalendarDetailsHref({ id: "direct", status: "confirmed" }, "uploaded", uploads)
		).toBe("/appointments/direct")
	})
})
