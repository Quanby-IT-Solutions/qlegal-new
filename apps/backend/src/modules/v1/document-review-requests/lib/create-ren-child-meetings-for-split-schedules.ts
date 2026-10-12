import { eq } from "drizzle-orm"

import {
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	nonEnpSessionSignerSlots,
	rolesFromSessionSignerSlots,
	type SessionSignerSlot,
} from "@repo/contracts"
import { appointmentDocuments, appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { computeCanStart } from "@/modules/v1/appointments/lib/compute-can-start"

type DocumentReviewRequestRow = typeof documentReviewRequests.$inferSelect

export type RenChildMeetingNotarizationType =
	| "acknowledgment"
	| "jurat"
	| "oath_affirmation"
	| "copy_certification"
	| "signature_witnessing"

export type CreateRenChildMeetingsArgs = {
	parentAppointmentId: string
	row: Pick<
		DocumentReviewRequestRow,
		| "clientUserId"
		| "enpUserId"
		| "title"
		| "note"
		| "quoteDurationMinutes"
		| "quoteNotes"
		| "sessionMode"
		| "clientAppearanceMode"
		| "appointmentPurpose"
		| "clientRecordingRequested"
		| "enpRecordingRequested"
	>
	slots: SessionSignerSlot[]
	primaryNotarizationType: RenChildMeetingNotarizationType
	now?: Date
}

/**
 * One child REN meeting per non-ENP signer when schedules differ.
 * Parent becomes the billing/registry shell (`canStart: false`).
 * Idempotent: skips insert when children already exist for the parent.
 */
export async function createRenChildMeetingsForSplitSchedules(
	args: CreateRenChildMeetingsArgs
): Promise<string[]> {
	const children = nonEnpSessionSignerSlots(args.slots)
	if (!children.length) return []

	const enpUserId = args.row.enpUserId
	if (!enpUserId) return []

	const existing = await db
		.select({ id: appointments.id })
		.from(appointments)
		.where(eq(appointments.parentAppointmentId, args.parentAppointmentId))
	if (existing.length > 0) {
		return existing.map(row => row.id)
	}

	const now = args.now ?? new Date()
	const parentDocs = await db
		.select()
		.from(appointmentDocuments)
		.where(eq(appointmentDocuments.appointmentId, args.parentAppointmentId))

	await db
		.update(appointments)
		.set({
			sessionSignerSlots: args.slots,
			sessionSignerRoles: rolesFromSessionSignerSlots(args.slots),
			expectedSessionSignerCount: args.slots.length,
			/** Parent is the billing/registry shell; ENP starts each child meeting. */
			canStart: false,
			updatedAt: now,
		})
		.where(eq(appointments.id, args.parentAppointmentId))

	const childIds: string[] = []
	const leadMinutes = env.APPOINTMENT_SESSION_LEAD_MINUTES
	const durationMinutes =
		args.row.quoteDurationMinutes ??
		((args.row.appointmentPurpose ?? "notarization") === "consultation"
			? CONSULTATION_DEFAULT_DURATION_MINUTES
			: 60)

	for (const slot of children) {
		const childRoles: SessionSignerSlot[] = [
			{
				role: "enp",
				scheduledAt: slot.scheduledAt,
			},
			slot,
		]
		const scheduledAt = new Date(slot.scheduledAt)
		const canStart = computeCanStart({
			status: "confirmed",
			scheduledAt,
			durationMinutes,
			now,
			leadMinutes,
		})
		const [child] = await db
			.insert(appointments)
			.values({
				clientUserId: args.row.clientUserId,
				enpUserId,
				title: `${args.row.title} · ${slot.role === "principal" ? "Client" : "Witness"}`,
				description: args.row.note,
				status: "confirmed",
				kind: "standard",
				scheduledAt,
				durationMinutes,
				notes: args.row.quoteNotes ?? null,
				notarizationType: args.primaryNotarizationType,
				sessionMode: args.row.sessionMode,
				appointmentPurpose: args.row.appointmentPurpose ?? "notarization",
				clientAppearanceMode:
					args.row.sessionMode === "hybrid"
						? args.row.clientAppearanceMode === "remote"
							? "remote"
							: "in_person"
						: null,
				clientRecordingRequested: args.row.clientRecordingRequested ?? false,
				enpRecordingRequested: args.row.enpRecordingRequested ?? false,
				confirmedAt: now,
				canStart,
				expectedSessionSignerCount: 2,
				sessionSignerRoles: rolesFromSessionSignerSlots(childRoles),
				sessionSignerSlots: childRoles,
				parentAppointmentId: args.parentAppointmentId,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!child) continue
		childIds.push(child.id)
		if (!parentDocs.length) continue
		await db.insert(appointmentDocuments).values(
			parentDocs.map(doc => ({
				appointmentId: child.id,
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName,
				documentType: doc.documentType,
				notarizationType: doc.notarizationType,
				feePhp: doc.feePhp,
				edstCount: doc.edstCount,
				enpDocumentTypeId: doc.enpDocumentTypeId,
				expectedSessionSignerCount: 2,
				sessionSignerRoles: rolesFromSessionSignerSlots(childRoles),
				sessionSignerSlots: childRoles,
				createdAt: now,
			}))
		)
	}

	return childIds
}
