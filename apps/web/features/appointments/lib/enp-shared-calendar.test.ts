import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import {
	buildEnpCalendarEntries,
	enpCalendarSource,
	enpScheduleOccupiedMinutes,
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

	it("shows a REN and a consultation on the same schedule with each kind's hold", () => {
		const ren = appointment({
			id: "ren",
			enpId: "enp-1",
			title: "Remote jurat",
			appointmentPurpose: "notarization",
			durationMinutes: 60,
			scheduledAt: "2026-11-09T07:30:00.000Z",
		})
		const consultation = appointment({
			id: "consult",
			enpId: "enp-1",
			title: "Consultation",
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			scheduledAt: "2026-11-09T09:00:00.000Z",
		})

		expect(enpScheduleOccupiedMinutes(ren)).toBe(60)
		expect(enpScheduleOccupiedMinutes(consultation)).toBe(60)

		const entries = buildEnpCalendarEntries([ren, consultation], [], "enp-1")
		expect(entries.map(entry => [entry.appointment.id, entry.source])).toEqual([
			["ren", "scheduled"],
			["consult", "scheduled"],
		])
		expect(entries[0]!.end.getTime() - entries[0]!.start.getTime()).toBe(60 * 60_000)
		expect(entries[1]!.end.getTime() - entries[1]!.start.getTime()).toBe(60 * 60_000)
	})
})
