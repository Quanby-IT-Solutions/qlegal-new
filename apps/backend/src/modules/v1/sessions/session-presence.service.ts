import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq } from "drizzle-orm"

import type {
	CapturePresenceInput,
	PresenceBlockedReason,
	PresenceCaptureResult,
	PresenceStatusResult,
} from "@repo/contracts"
import {
	appointments,
	auditEvents,
	livenessValidations,
	meetingSignatureRequests,
	sessionPresenceCaptures,
	sessionRoomGuestInvites,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"
import {
	allowsIenPresencePath,
	defaultPresenceModeForSigner,
	isSequentialIenStyleSession,
	usesHybridMixedPresence,
} from "@/modules/v1/appointments/lib/hybrid-presence-mode"

import { isDevSessionLivenessBypass } from "./lib/is-dev-session-liveness-bypass"
import { isHybridOfficeInvitee } from "./lib/is-hybrid-office-invitee"
import { isSessionRoomGuestForAppointment } from "./lib/is-session-room-guest"
import { calculateDistanceKm } from "./lib/location-verification"
import { getRecentAllowedLocationAudit } from "./location-verification.service"

const SESSION_PRESENCE_AUDIT_EVENT = "session_presence_verify"

type PresenceRole = "enp" | "client"

interface AppointmentParties {
	enpUserId: string | null
	clientUserId: string | null
	kind: "standard" | "quicksign" | "commission_hearing"
	sessionMode: "remote" | "in_person" | "hybrid"
}

type SelfState = PresenceStatusResult["self"]

function isSequentialIenQuicksign(apt: AppointmentParties): boolean {
	return isSequentialIenStyleSession(apt)
}

function presenceTtlMs(): number {
	return env.SESSION_PRESENCE_TTL_MIN * 60_000
}

function isFresh(capturedAt: Date | null | undefined, ttlMs: number): boolean {
	if (!capturedAt) return false
	return Date.now() - capturedAt.getTime() <= ttlMs
}

async function loadAppointmentParties(appointmentId: string): Promise<AppointmentParties> {
	const [apt] = await db
		.select({
			enpUserId: appointments.enpUserId,
			clientUserId: appointments.clientUserId,
			kind: appointments.kind,
			sessionMode: appointments.sessionMode,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)

	if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
	return apt
}

function resolveRole(userId: string, apt: AppointmentParties): PresenceRole {
	return apt.enpUserId === userId ? "enp" : "client"
}

async function isIenQuicksignWitness(appointmentId: string, userId: string): Promise<boolean> {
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

async function loadUserPresenceMode(
	appointmentId: string,
	userId: string,
	apt: AppointmentParties
): Promise<"in_person" | "remote"> {
	const [row] = await db
		.select({
			presenceMode: meetingSignatureRequests.presenceMode,
			signerRole: meetingSignatureRequests.signerRole,
		})
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, appointmentId),
				eq(meetingSignatureRequests.signerUserId, userId)
			)
		)
		.limit(1)
	if (row?.presenceMode === "in_person" || row?.presenceMode === "remote") {
		return row.presenceMode
	}

	const [inviteByUser] = await db
		.select({ presenceMode: sessionRoomGuestInvites.presenceMode })
		.from(sessionRoomGuestInvites)
		.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
		.where(
			and(
				eq(sessionRooms.appointmentId, appointmentId),
				eq(sessionRoomGuestInvites.inviteeUserId, userId)
			)
		)
		.limit(1)
	if (inviteByUser?.presenceMode === "in_person" || inviteByUser?.presenceMode === "remote") {
		return inviteByUser.presenceMode
	}

	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const emailNorm = user?.email?.trim().toLowerCase()
	if (emailNorm) {
		const [inviteByEmail] = await db
			.select({ presenceMode: sessionRoomGuestInvites.presenceMode })
			.from(sessionRoomGuestInvites)
			.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
			.where(
				and(
					eq(sessionRooms.appointmentId, appointmentId),
					eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
				)
			)
			.limit(1)
		if (
			inviteByEmail?.presenceMode === "in_person" ||
			inviteByEmail?.presenceMode === "remote"
		) {
			return inviteByEmail.presenceMode
		}
	}

	const role =
		userId === apt.enpUserId
			? "notary"
			: userId === apt.clientUserId
				? "principal"
				: row?.signerRole === "witness"
					? "witness"
					: "principal"
	return defaultPresenceModeForSigner({ sessionMode: apt.sessionMode, signerRole: role })
}

/** ENP, principal (client), IEN witness, or hybrid office invitee may use the presence gate. */
async function assertPresenceAccess(
	userId: string,
	apt: AppointmentParties,
	appointmentId: string
): Promise<void> {
	if (usesHybridMixedPresence(apt.sessionMode)) {
		const presenceMode = await loadUserPresenceMode(appointmentId, userId, apt)
		if (
			!allowsIenPresencePath({
				sessionMode: apt.sessionMode,
				kind: apt.kind,
				presenceMode,
			})
		) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"In-person presence applies only to hybrid office parties. Remote parties join the video meeting instead.",
			})
		}
	}

	if (userId === apt.enpUserId || userId === apt.clientUserId) return
	if (await isSessionRoomGuestForAppointment(appointmentId, userId)) return
	if (isSequentialIenQuicksign(apt) && (await isIenQuicksignWitness(appointmentId, userId))) {
		return
	}
	if (
		usesHybridMixedPresence(apt.sessionMode) &&
		(await isHybridOfficeInvitee(appointmentId, userId))
	) {
		return
	}

	throw new ORPCError("FORBIDDEN", { message: "Not a party to this appointment" })
}

/**
 * Whether this user has a liveness pass for this appointment. Mirrors
 * `getSessionLivenessStatus` (status = pass, no recency window) so the gate's
 * precondition matches the "Complete" badge the UI shows. Liveness has its own
 * per-appointment lifecycle; only the GPS capture freshness governs proximity.
 */
async function hasLivenessPass(userId: string, appointmentId: string): Promise<boolean> {
	if (await isDevSessionLivenessBypass(userId)) return true

	const [row] = await db
		.select({ id: livenessValidations.id })
		.from(livenessValidations)
		.where(
			and(
				eq(livenessValidations.userId, userId),
				eq(livenessValidations.appointmentId, appointmentId),
				eq(livenessValidations.status, "pass")
			)
		)
		.orderBy(desc(livenessValidations.createdAt))
		.limit(1)
	return !!row
}

function selfBlockedReason(self: SelfState): PresenceBlockedReason {
	if (!self.captured) return "self_not_captured"
	if (!self.livenessPassed) return "liveness_missing"
	if (!self.locationVerified) return "location_missing"
	if (!self.fresh) return "self_stale"
	return "self_not_captured"
}

/**
 * Pure read of the mutual presence gate state for a user + appointment. Trusts the
 * `locationVerified`/`livenessPassed` snapshot booleans (verified server-side at capture)
 * and recomputes freshness + proximity at read time. Exported as a standalone function so
 * `resolveSignUrl` can defensively re-check the gate without a DI cycle.
 */
export async function evaluatePresenceGate(
	userId: string,
	appointmentId: string
): Promise<PresenceStatusResult> {
	const apt = await loadAppointmentParties(appointmentId)
	await assertPresenceAccess(userId, apt, appointmentId)

	const role = resolveRole(userId, apt)
	const counterpartUserId = role === "enp" ? apt.clientUserId : apt.enpUserId
	const sequentialIenQuicksign = isSequentialIenQuicksign(apt)
	const counterpartRequired =
		!sequentialIenQuicksign && Boolean(counterpartUserId) && counterpartUserId !== userId

	const ttlMs = presenceTtlMs()
	const radiusMeters = env.SESSION_PROXIMITY_MAX_M
	const freshnessTtlMinutes = env.SESSION_PRESENCE_TTL_MIN

	const [myRow] = await db
		.select()
		.from(sessionPresenceCaptures)
		.where(
			and(
				eq(sessionPresenceCaptures.appointmentId, appointmentId),
				eq(sessionPresenceCaptures.userId, userId)
			)
		)
		.limit(1)

	const cpRow = counterpartUserId
		? (
				await db
					.select()
					.from(sessionPresenceCaptures)
					.where(
						and(
							eq(sessionPresenceCaptures.appointmentId, appointmentId),
							eq(sessionPresenceCaptures.userId, counterpartUserId)
						)
					)
					.limit(1)
			)[0]
		: undefined

	const self: SelfState = {
		captured: !!myRow,
		fresh: isFresh(myRow?.capturedAt, ttlMs),
		locationVerified: myRow?.locationVerified ?? false,
		livenessPassed: myRow?.livenessPassed ?? false,
		capturedAt: myRow?.capturedAt?.toISOString() ?? null,
	}

	const counterpart = {
		present: !!cpRow && (cpRow.locationVerified ?? false) && (cpRow.livenessPassed ?? false),
		fresh: isFresh(cpRow?.capturedAt, ttlMs),
		capturedAt: cpRow?.capturedAt?.toISOString() ?? null,
	}

	let distanceMeters: number | null = null
	let withinRadius: boolean | null = null
	const devRelaxProximity =
		env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_PROXIMITY === "true"
	if (myRow && cpRow) {
		distanceMeters = Math.round(
			calculateDistanceKm(myRow.latitude, myRow.longitude, cpRow.latitude, cpRow.longitude) * 1000
		)
		withinRadius = devRelaxProximity ? true : distanceMeters <= radiusMeters
	}

	const selfReady =
		self.locationVerified && self.livenessPassed && (self.fresh || sequentialIenQuicksign)

	let gateOpen: boolean
	let blockedReason: PresenceBlockedReason | null = null

	if (!counterpartRequired) {
		gateOpen = selfReady
		if (!gateOpen) blockedReason = selfBlockedReason(self)
	} else {
		const counterpartReady = counterpart.present && counterpart.fresh
		gateOpen = selfReady && counterpartReady && withinRadius === true
		if (!gateOpen) {
			if (!selfReady) blockedReason = selfBlockedReason(self)
			else if (!counterpart.present) blockedReason = "counterpart_absent"
			else if (!counterpart.fresh) blockedReason = "counterpart_stale"
			else if (withinRadius === false) blockedReason = "too_far"
			else blockedReason = "counterpart_absent"
		}
	}

	return {
		gateOpen,
		self,
		counterpart,
		counterpartRequired,
		withinRadius,
		distanceMeters,
		radiusMeters,
		freshnessTtlMinutes,
		blockedReason,
	}
}

/**
 * Whether the presence gate is open for this user + appointment. Used by
 * `resolveSignUrl` to gate DocOnChain sign-link minting (mirrors the UI gate so a
 * client cannot skip the check by calling resolve directly).
 */
export async function isPresenceGateOpenForUser(
	userId: string,
	appointmentId: string
): Promise<boolean> {
	const state = await evaluatePresenceGate(userId, appointmentId)
	return state.gateOpen
}

/** True when this user has completed liveness + location at least once for the appointment. */
export async function hasCapturedInPersonPresence(
	userId: string,
	appointmentId: string
): Promise<boolean> {
	const [row] = await db
		.select({
			livenessPassed: sessionPresenceCaptures.livenessPassed,
			locationVerified: sessionPresenceCaptures.locationVerified,
		})
		.from(sessionPresenceCaptures)
		.where(
			and(
				eq(sessionPresenceCaptures.appointmentId, appointmentId),
				eq(sessionPresenceCaptures.userId, userId)
			)
		)
		.limit(1)
	return Boolean(row?.livenessPassed && row?.locationVerified)
}

@Injectable()
export class SessionPresenceService {
	private readonly log = new Logger(SessionPresenceService.name)

	async capturePresence(
		ctx: QlegalSessionContext | null,
		input: CapturePresenceInput
	): Promise<PresenceCaptureResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		const apt = await loadAppointmentParties(input.appointmentId)
		await assertPresenceAccess(ctx.userId, apt, input.appointmentId)
		const role = resolveRole(ctx.userId, apt)
		const maxAccuracy = env.SESSION_GPS_MAX_ACCURACY_M

		if (input.accuracyMeters !== undefined && input.accuracyMeters > maxAccuracy) {
			throw new ORPCError("BAD_REQUEST", {
				message: `GPS accuracy is ${input.accuracyMeters.toFixed(1)}m, above the ${maxAccuracy}m threshold. Move to an open area and retry.`,
			})
		}

		const livenessOk = await hasLivenessPass(ctx.userId, input.appointmentId)
		if (!livenessOk) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Complete the liveness check before capturing your presence.",
			})
		}

		const locationOk =
			(await getRecentAllowedLocationAudit(ctx.userId, input.appointmentId)) !== null
		if (!locationOk) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Verify your location before capturing your presence.",
			})
		}

		const now = new Date()
		const values = {
			role,
			latitude: input.latitude,
			longitude: input.longitude,
			accuracyMeters: input.accuracyMeters ?? null,
			locationVerified: true,
			livenessPassed: true,
			status: "pending" as const,
			capturedAt: now,
			updatedAt: now,
		}

		await db
			.insert(sessionPresenceCaptures)
			.values({
				id: randomUUID(),
				appointmentId: input.appointmentId,
				userId: ctx.userId,
				...values,
			})
			.onConflictDoUpdate({
				target: [sessionPresenceCaptures.appointmentId, sessionPresenceCaptures.userId],
				set: values,
			})

		const state = await evaluatePresenceGate(ctx.userId, input.appointmentId)
		await this.persistComputed(input.appointmentId, state)
		await this.emitAudit(ctx, input.appointmentId, role, input, state)

		return { ...state, captured: true }
	}

	async getPresenceStatus(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<PresenceStatusResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
		const apt = await loadAppointmentParties(appointmentId)
		await assertPresenceAccess(ctx.userId, apt, appointmentId)
		return evaluatePresenceGate(ctx.userId, appointmentId)
	}

	/** Mirror the computed distance/proximity onto the persisted rows for audit/inspection. */
	private async persistComputed(appointmentId: string, state: PresenceStatusResult): Promise<void> {
		try {
			await db
				.update(sessionPresenceCaptures)
				.set({
					distanceToCounterpartM: state.distanceMeters ?? null,
					withinRadius: state.withinRadius ?? null,
					status: state.gateOpen ? "ready" : "pending",
					updatedAt: new Date(),
				})
				.where(eq(sessionPresenceCaptures.appointmentId, appointmentId))
		} catch (error) {
			this.log.error("Failed to persist computed presence proximity", error)
		}
	}

	private async emitAudit(
		ctx: QlegalSessionContext,
		appointmentId: string,
		role: PresenceRole,
		input: CapturePresenceInput,
		state: PresenceStatusResult
	): Promise<void> {
		try {
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: ctx.userId,
				subOrgId: ctx.subOrgIds[0] ?? null,
				eventType: SESSION_PRESENCE_AUDIT_EVENT,
				targetTable: "appointments",
				targetId: appointmentId,
				payload: {
					appointmentId,
					role,
					latitude: input.latitude,
					longitude: input.longitude,
					accuracyMeters: input.accuracyMeters ?? null,
					locationVerified: state.self.locationVerified,
					livenessPassed: state.self.livenessPassed,
					distanceToCounterpartM: state.distanceMeters,
					withinRadius: state.withinRadius,
					radiusMeters: state.radiusMeters,
					gateOpen: state.gateOpen,
					status: state.gateOpen ? "ready" : "pending",
					blockedReason: state.blockedReason,
				},
				occurredAt: new Date(),
			})
		} catch (error) {
			this.log.error("Failed to emit session_presence_verify audit event", error)
		}
	}
}
