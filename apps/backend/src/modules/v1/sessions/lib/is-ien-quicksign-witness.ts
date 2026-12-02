import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"

import { appointmentSupportsIenSigning } from "@repo/contracts"
import {
	appointments,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	sessionRoomGuestInvites,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { defaultSigningProviderForNewProjects } from "@/common/signing/default-signing-provider"

type IenAppointmentShape = {
	id: string
	kind: "standard" | "quicksign" | "commission_hearing"
	sessionMode: "remote" | "in_person" | "hybrid"
}

function isIenSigningAppointment(apt: Pick<IenAppointmentShape, "kind" | "sessionMode">): boolean {
	return appointmentSupportsIenSigning(apt)
}

async function isAssignedWitness(appointmentId: string, userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: meetingSignatureRequests.id })
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, appointmentId),
				eq(meetingSignatureRequests.signerUserId, userId),
				eq(meetingSignatureRequests.signerRole, "witness")
			)
		)
		.limit(1)
	return !!row
}

async function isAssignedInPersonWitness(appointmentId: string, userId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: meetingSignatureRequests.id })
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, appointmentId),
				eq(meetingSignatureRequests.signerUserId, userId),
				eq(meetingSignatureRequests.signerRole, "witness"),
				eq(meetingSignatureRequests.appearanceMode, "in_person")
			)
		)
		.limit(1)
	return !!row
}

async function loadUserEmail(userId: string): Promise<string | null> {
	const [row] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const email = row?.email?.trim().toLowerCase()
	return email || null
}

/**
 * Hybrid: a guest the ENP invited as in-person (IEN) before any document signer row exists.
 * Matches the invite by user id or email so late registrations still get access.
 */
async function hasInPersonHybridInvite(appointmentId: string, userId: string): Promise<boolean> {
	const email = await loadUserEmail(userId)
	const [row] = await db
		.select({ id: sessionRoomGuestInvites.id })
		.from(sessionRoomGuestInvites)
		.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
		.where(
			and(
				eq(sessionRooms.appointmentId, appointmentId),
				eq(sessionRoomGuestInvites.appearanceMode, "in_person"),
				email
					? or(
							eq(sessionRoomGuestInvites.inviteeUserId, userId),
							eq(sessionRoomGuestInvites.inviteeEmail, email)
						)
					: eq(sessionRoomGuestInvites.inviteeUserId, userId)
			)
		)
		.limit(1)
	return !!row
}

/** True when a QuickSign project on this appointment lists the user's email as a witness signer. */
async function isWitnessOnQuicksignProjectByEmail(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const email = await loadUserEmail(userId)
	if (!email) return false

	const [row] = await db
		.select({ id: quicksignSigners.id })
		.from(quicksignSigners)
		.innerJoin(quicksignProjects, eq(quicksignProjects.id, quicksignSigners.projectId))
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				eq(quicksignSigners.role, "witness"),
				sql`lower(${quicksignSigners.email}) = ${email}`
			)
		)
		.limit(1)
	return !!row
}

/**
 * When a registered user matches a project witness email but has no MSR row yet
 * (invite sent before account existed, or finalize skipped the assignment), create
 * pending witness MSR rows for each matching document.
 */
export async function linkIenWitnessMeetingSignatureRequestsIfNeeded(
	appointmentId: string,
	userId: string
): Promise<void> {
	const email = await loadUserEmail(userId)
	if (!email) return

	const projectDocs = await db
		.select({
			documentFileObjectId: quicksignProjects.documentFileObjectId,
		})
		.from(quicksignSigners)
		.innerJoin(quicksignProjects, eq(quicksignProjects.id, quicksignSigners.projectId))
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				eq(quicksignSigners.role, "witness"),
				sql`lower(${quicksignSigners.email}) = ${email}`
			)
		)

	const documentIds = [
		...new Set(
			projectDocs.map(r => r.documentFileObjectId?.trim()).filter((id): id is string => Boolean(id))
		),
	]
	if (!documentIds.length) return

	const [apt] = await db
		.select({
			scheduledAt: appointments.scheduledAt,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)

	const now = new Date()
	const fallbackSchedule = apt?.scheduledAt ?? null

	for (const documentFileObjectId of documentIds) {
		const [existing] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		if (existing) continue

		const [maxOrder] = await db
			.select({
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
				)
			)
			.orderBy(desc(meetingSignatureRequests.signingOrder))
			.limit(1)

		await db
			.insert(meetingSignatureRequests)
			.values({
				appointmentId,
				documentFileObjectId,
				signerUserId: userId,
				signerRole: "witness",
				signingOrder: (maxOrder?.signingOrder ?? 0) + 1,
				status: "pending",
				scheduledAt: fallbackSchedule,
				signingProvider: defaultSigningProviderForNewProjects(),
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoNothing()
	}
}

/**
 * Ensure a witness MSR row exists for a known platform user on one document
 * (called when sending IEN witness invite emails).
 */
export async function ensureIenWitnessMeetingSignatureRequest(args: {
	appointmentId: string
	documentFileObjectId: string
	userId: string
}): Promise<void> {
	const [existing] = await db
		.select({ id: meetingSignatureRequests.id })
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, args.appointmentId),
				eq(meetingSignatureRequests.documentFileObjectId, args.documentFileObjectId),
				eq(meetingSignatureRequests.signerUserId, args.userId)
			)
		)
		.limit(1)
	if (existing) return

	const [apt] = await db
		.select({ scheduledAt: appointments.scheduledAt })
		.from(appointments)
		.where(eq(appointments.id, args.appointmentId))
		.limit(1)

	const [maxOrder] = await db
		.select({
			signingOrder: meetingSignatureRequests.signingOrder,
		})
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, args.appointmentId),
				eq(meetingSignatureRequests.documentFileObjectId, args.documentFileObjectId)
			)
		)
		.orderBy(desc(meetingSignatureRequests.signingOrder))
		.limit(1)

	const now = new Date()
	await db
		.insert(meetingSignatureRequests)
		.values({
			appointmentId: args.appointmentId,
			documentFileObjectId: args.documentFileObjectId,
			signerUserId: args.userId,
			signerRole: "witness",
			signingOrder: (maxOrder?.signingOrder ?? 0) + 1,
			status: "pending",
			scheduledAt: apt?.scheduledAt ?? null,
			signingProvider: defaultSigningProviderForNewProjects(),
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing()
}

/**
 * True when the user is an assigned witness on an in-person QuickSign (IEN) appointment,
 * or a hybrid session witness with appearanceMode=in_person.
 * These witnesses often never join a LiveKit room, so session-room guest checks alone
 * are insufficient for appointment / lobby / presence access.
 *
 * Also true when the user's email matches a QuickSign project witness signer (late
 * registration after invite), after lazily linking MSR rows when needed.
 */
export async function isIenQuicksignWitness(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const [apt] = await db
		.select({
			id: appointments.id,
			kind: appointments.kind,
			sessionMode: appointments.sessionMode,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)

	if (!apt || !isIenSigningAppointment(apt)) return false
	return isIenQuicksignWitnessOnAppointment(apt, userId)
}

/** Same check when the appointment row is already loaded (avoids a second appointments query). */
export async function isIenQuicksignWitnessOnAppointment(
	apt: IenAppointmentShape,
	userId: string
): Promise<boolean> {
	if (!isIenSigningAppointment(apt)) return false
	if (apt.sessionMode === "hybrid") {
		if (await isAssignedInPersonWitness(apt.id, userId)) return true
		return hasInPersonHybridInvite(apt.id, userId)
	}
	if (await isAssignedWitness(apt.id, userId)) return true

	if (!(await isWitnessOnQuicksignProjectByEmail(apt.id, userId))) return false

	await linkIenWitnessMeetingSignatureRequestsIfNeeded(apt.id, userId)
	return isAssignedWitness(apt.id, userId) || isWitnessOnQuicksignProjectByEmail(apt.id, userId)
}

/**
 * True when a QuickSign project on this appointment lists the user's email as a
 * still-unsigned principal or witness (IEN additional to-sign parties).
 */
async function isToSignOnQuicksignProjectByEmail(
	appointmentId: string,
	userId: string
): Promise<boolean> {
	const email = await loadUserEmail(userId)
	if (!email) return false

	const [row] = await db
		.select({ id: quicksignSigners.id })
		.from(quicksignSigners)
		.innerJoin(quicksignProjects, eq(quicksignProjects.id, quicksignSigners.projectId))
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				inArray(quicksignSigners.role, ["principal", "witness"]),
				isNull(quicksignSigners.signedAt),
				sql`lower(${quicksignSigners.email}) = ${email}`
			)
		)
		.limit(1)
	return !!row
}

/**
 * When a registered user matches a to-sign QuickSign principal/witness email but
 * has no MSR row yet (Add Signers / invite sent before the account existed), create
 * pending MSR rows for each matching document.
 */
export async function linkIenToSignMeetingSignatureRequestsIfNeeded(
	appointmentId: string,
	userId: string
): Promise<void> {
	const email = await loadUserEmail(userId)
	if (!email) return

	const projectDocs = await db
		.select({
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			role: quicksignSigners.role,
		})
		.from(quicksignSigners)
		.innerJoin(quicksignProjects, eq(quicksignProjects.id, quicksignSigners.projectId))
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				inArray(quicksignSigners.role, ["principal", "witness"]),
				isNull(quicksignSigners.signedAt),
				sql`lower(${quicksignSigners.email}) = ${email}`
			)
		)

	const [apt] = await db
		.select({ scheduledAt: appointments.scheduledAt })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	const now = new Date()
	const fallbackSchedule = apt?.scheduledAt ?? null
	const seen = new Set<string>()

	for (const row of projectDocs) {
		const documentFileObjectId = row.documentFileObjectId?.trim()
		if (!documentFileObjectId || seen.has(documentFileObjectId)) continue
		seen.add(documentFileObjectId)

		const [existing] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		if (existing) continue

		const [maxOrder] = await db
			.select({
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
				)
			)
			.orderBy(desc(meetingSignatureRequests.signingOrder))
			.limit(1)

		const role = row.role === "witness" ? "witness" : "principal"
		await db
			.insert(meetingSignatureRequests)
			.values({
				appointmentId,
				documentFileObjectId,
				signerUserId: userId,
				signerRole: role,
				signingOrder: (maxOrder?.signingOrder ?? 0) + 1,
				status: "pending",
				scheduledAt: fallbackSchedule,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoNothing()
	}
}

/** True when this IEN user still needs to sign and is listed on a QuickSign project by email. */
export async function isIenQuicksignToSignPartyOnAppointment(
	apt: IenAppointmentShape,
	userId: string
): Promise<boolean> {
	if (!isIenSigningAppointment(apt)) return false
	if (!(await isToSignOnQuicksignProjectByEmail(apt.id, userId))) return false
	await linkIenToSignMeetingSignatureRequestsIfNeeded(apt.id, userId)
	return true
}
