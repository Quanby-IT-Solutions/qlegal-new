/** Frontend-only sample finished sessions for rating UI demos. */

import type { Appointment } from "@repo/contracts"

export interface SampleEndedSessionRef {
	id: string
	enpId: string
	enpName: string
	scheduledAt: string
}

const SAMPLE_SESSION_DEFS = [
	{
		id: "sample-ended-session-001",
		title: "Deed of Absolute Sale",
		daysAgo: 2,
		sessionMode: "remote" as const,
		notarizationType: "acknowledgment" as const,
	},
	{
		id: "sample-ended-session-002",
		title: "Affidavit of Loss",
		daysAgo: 5,
		sessionMode: "hybrid" as const,
		notarizationType: "jurat" as const,
	},
	{
		id: "sample-ended-session-003",
		title: "Special Power of Attorney",
		daysAgo: 9,
		sessionMode: "in_person" as const,
		notarizationType: "acknowledgment" as const,
	},
] as const

function daysAgoIso(daysAgo: number): string {
	const date = new Date()
	date.setHours(10, 0, 0, 0)
	date.setDate(date.getDate() - daysAgo)
	return date.toISOString()
}

/**
 * Build 3 sample ended appointments from the first directory notaries.
 * Used so Rate / Recent sessions can be tried without a finished live session.
 */
export function buildSampleEndedAppointments(
	notaries: Array<{ id: string; displayName: string }>
): Appointment[] {
	const targets = notaries.slice(0, SAMPLE_SESSION_DEFS.length)
	if (targets.length === 0) return []

	const now = new Date()

	return SAMPLE_SESSION_DEFS.slice(0, targets.length).map((def, index) => {
		const notary = targets[index]!
		const scheduledAt = daysAgoIso(def.daysAgo)

		return {
			id: def.id,
			clientId: "sample-client",
			clientName: "Sample Client",
			enpId: notary.id,
			enpName: notary.displayName,
			title: def.title,
			description: "Sample finished session for rating demo.",
			status: "ended",
			scheduledAt,
			durationMinutes: 30,
			location: null,
			isVirtual: def.sessionMode !== "in_person",
			meetingUrl: null,
			notes: null,
			notarizationType: def.notarizationType,
			sessionMode: def.sessionMode,
			appointmentPurpose: "notarization",
			clientAppearanceMode: def.sessionMode === "hybrid" ? "in_person" : null,
			enpAppearanceMode: null,
			kind: "standard",
			documentsCount: 1,
			canStart: false,
			canRejoin: false,
			enbSigningStatus: "completed",
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
			sessionSignerSlots: [],
			sessionSignerSlotSigned: [],
			signerAdmissionMode: "shared_room",
			childAppointmentIds: [],
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			viewerIsGuestInvitee: false,
			viewerInviteRole: null,
			viewerAppearanceMode: null,
			createdAt: now,
			updatedAt: now,
		} satisfies Appointment
	})
}

export function toSampleEndedSessionRefs(appointments: Appointment[]): SampleEndedSessionRef[] {
	return appointments.map(item => ({
		id: item.id,
		enpId: item.enpId,
		enpName: item.enpName,
		scheduledAt: item.scheduledAt,
	}))
}

/** Merge sample ended sessions ahead of real ones, skipping duplicate ids. */
export function mergeSampleEndedAppointments(
	real: Appointment[],
	samples: Appointment[]
): Appointment[] {
	const seen = new Set(real.map(item => item.id))
	const extras = samples.filter(item => !seen.has(item.id))
	return [...extras, ...real]
}

export function mergeSampleEndedSessionRefs(
	real: SampleEndedSessionRef[],
	samples: SampleEndedSessionRef[]
): SampleEndedSessionRef[] {
	const seen = new Set(real.map(item => item.id))
	const realEnpIds = new Set(real.map(item => item.enpId))
	// Prefer real finished sessions for an ENP; only add sample when that ENP has none.
	const extras = samples.filter(item => !seen.has(item.id) && !realEnpIds.has(item.enpId))
	return [...extras, ...real]
}
