"use client"

export type AppointmentStatus = "pending" | "confirmed" | "in_session" | "ended" | "declined"

export type SessionMode = "remote" | "in-person" | "hybrid"

export type NotarizationType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"

export interface Appointment {
	id: string
	notaryName: string
	notaryId: string
	clientName: string
	clientId: string
	status: AppointmentStatus
	notarizationType: NotarizationType
	mode: SessionMode
	scheduledDate: string
	scheduledTime: string
	purpose: string
	declineReason?: string
	canStart: boolean
	canRejoin: boolean
	fileCount: number
}

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
	pending: "Pending",
	confirmed: "Confirmed",
	in_session: "In Session",
	ended: "Ended",
	declined: "Declined",
}

export const NOTARIZATION_TYPE_LABELS: Record<NotarizationType, string> = {
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath_affirmation: "Oath / Affirmation",
	copy_certification: "Copy Certification",
	signature_witnessing: "Signature Witnessing",
}

export const MODE_LABELS: Record<SessionMode, string> = {
	remote: "Remote",
	"in-person": "In-Person",
	hybrid: "Hybrid",
}

export const FIXTURE_APPOINTMENTS: Appointment[] = [
	{
		id: "appt-001",
		notaryName: "Maria Cruz",
		notaryId: "notary-001",
		clientName: "Juan Dela Cruz",
		clientId: "client-001",
		status: "pending",
		notarizationType: "acknowledgment",
		mode: "remote",
		scheduledDate: "2026-05-05",
		scheduledTime: "10:00",
		purpose: "Deed of Sale for property transfer in Makati City",
		canStart: false,
		canRejoin: false,
		fileCount: 2,
	},
	{
		id: "appt-002",
		notaryName: "Jose Reyes",
		notaryId: "notary-002",
		clientName: "Ana Santos",
		clientId: "client-002",
		status: "pending",
		notarizationType: "jurat",
		mode: "in-person",
		scheduledDate: "2026-05-06",
		scheduledTime: "14:00",
		purpose: "Affidavit of Loss for passport replacement",
		canStart: false,
		canRejoin: false,
		fileCount: 1,
	},
	{
		id: "appt-003",
		notaryName: "Carmen Lim",
		notaryId: "notary-005",
		clientName: "Miguel Garcia",
		clientId: "client-003",
		status: "confirmed",
		notarizationType: "oath_affirmation",
		mode: "remote",
		scheduledDate: "2026-05-02",
		scheduledTime: "09:00",
		purpose: "Sworn statement for insurance claim",
		canStart: true,
		canRejoin: false,
		fileCount: 3,
	},
	{
		id: "appt-004",
		notaryName: "Maria Cruz",
		notaryId: "notary-001",
		clientName: "Ricardo Tan",
		clientId: "client-004",
		status: "confirmed",
		notarizationType: "copy_certification",
		mode: "hybrid",
		scheduledDate: "2026-05-03",
		scheduledTime: "11:00",
		purpose: "Certified true copy of diploma and transcript",
		canStart: false,
		canRejoin: false,
		fileCount: 4,
	},
	{
		id: "appt-005",
		notaryName: "Ana Santos",
		notaryId: "notary-003",
		clientName: "Carmen Lim",
		clientId: "client-005",
		status: "in_session",
		notarizationType: "signature_witnessing",
		mode: "remote",
		scheduledDate: "2026-04-30",
		scheduledTime: "15:00",
		purpose: "Witnessing of contract signing between two parties",
		canStart: false,
		canRejoin: true,
		fileCount: 2,
	},
	{
		id: "appt-006",
		notaryName: "Jose Reyes",
		notaryId: "notary-002",
		clientName: "Juan Dela Cruz",
		clientId: "client-001",
		status: "ended",
		notarizationType: "acknowledgment",
		mode: "remote",
		scheduledDate: "2026-04-25",
		scheduledTime: "10:00",
		purpose: "Special Power of Attorney for bank transactions",
		canStart: false,
		canRejoin: false,
		fileCount: 1,
	},
	{
		id: "appt-007",
		notaryName: "Ricardo Tan",
		notaryId: "notary-006",
		clientName: "Ana Santos",
		clientId: "client-002",
		status: "ended",
		notarizationType: "jurat",
		mode: "in-person",
		scheduledDate: "2026-04-20",
		scheduledTime: "16:00",
		purpose: "Joint affidavit for civil status correction",
		canStart: false,
		canRejoin: false,
		fileCount: 2,
	},
	{
		id: "appt-008",
		notaryName: "Maria Cruz",
		notaryId: "notary-001",
		clientName: "Miguel Garcia",
		clientId: "client-003",
		status: "declined",
		notarizationType: "acknowledgment",
		mode: "remote",
		scheduledDate: "2026-04-28",
		scheduledTime: "09:00",
		purpose: "Contract of lease for commercial space",
		declineReason: "Schedule conflict — notary is unavailable on requested date.",
		canStart: false,
		canRejoin: false,
		fileCount: 1,
	},
]

export function getAppointmentCounts() {
	const counts: Record<AppointmentStatus | "all", number> = {
		pending: 0,
		confirmed: 0,
		in_session: 0,
		ended: 0,
		declined: 0,
		all: FIXTURE_APPOINTMENTS.length,
	}
	for (const a of FIXTURE_APPOINTMENTS) {
		counts[a.status]++
	}
	return counts
}

export function getAppointmentsByStatus(status: AppointmentStatus | "all") {
	if (status === "all") return FIXTURE_APPOINTMENTS
	return FIXTURE_APPOINTMENTS.filter((a) => a.status === status)
}
