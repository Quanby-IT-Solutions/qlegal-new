import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq } from "drizzle-orm"

import {
	appointmentSupportsIenSigning,
	shouldEnforceIenProximityGate,
	type CapturePresenceAnchorInput,
	type CapturePresenceInput,
	type PresenceAnchorBlockedReason,
	type PresenceAnchorCaptureResult,
	type PresenceAnchorStatusResult,
	type PresenceBlockedReason,
	type PresenceCaptureResult,
	type PresenceStatusResult,
	type SignerAppearanceMode,
} from "@repo/contracts"
import {
	appointments,
	auditEvents,
	dailyLivenessValidations,
	livenessValidations,
	meetingSignatureRequests,
	sessionPresenceAnchors,
	sessionPresenceCaptures,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"

import { isDailyLivenessModuleEnabled } from "@/modules/v1/platform-modules/lib/daily-liveness-module"

import { isMeetingSigningParticipant } from "./lib/is-assigned-meeting-signer"
import { isDevSessionLivenessBypass } from "./lib/is-dev-session-liveness-bypass"
import { isSessionRoomGuestForAppointment } from "./lib/is-session-room-guest"
import { calculateDistanceKm } from "./lib/location-verification"
import { manilaCalendarDate } from "./lib/manila-calendar-date"
import { getRecentAllowedLocationAudit } from "./location-verification.service"

const SESSION_PRESENCE_AUDIT_EVENT = "session_presence_verify"
const SESSION_PRESENCE_ANCHOR_AUDIT_EVENT = "session_presence_anchor_capture"

type PresenceRole = "enp" | "client"

interface AppointmentParties {
	enpUserId: string | null
	clientUserId: string | null
	kind: "standard" | "quicksign" | "commission_hearing"
	sessionMode: "remote" | "in_person" | "hybrid"
}

type SelfState = PresenceStatusResult["self"]

function isSequentialIenQuicksign(apt: AppointmentParties): boolean {
	return appointmentSupportsIenSigning(apt)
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

/**
 * Strictest appearance across this appointment's signature requests for the user.
 * Prefer in_person when mixed so physical presence is still enforced for IEN duties.
 */
async function loadSignerAppearanceForPresence(
	appointmentId: string,
	userId: string
): Promise<SignerAppearanceMode | null> {
	const rows = await db
		.select({ appearanceMode: meetingSignatureRequests.appearanceMode })
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, appointmentId),
				eq(meetingSignatureRequests.signerUserId, userId)
			)
		)
	let hasRemote = false
	for (const row of rows) {
		if (row.appearanceMode === "in_person") return "in_person"
		if (row.appearanceMode === "remote") hasRemote = true
	}
	return hasRemote ? "remote" : null
}

/**
 * ENP, booking client, session-room guests, and IEN meeting participants
 * (assigned principals/witnesses/viewers, including additional QuickSign parties)
 * may use the presence gate.
 */
export async function assertPresenceAccess(
	userId: string,
	apt: AppointmentParties,
	appointmentId: string
): Promise<void> {
	if (userId === apt.enpUserId || userId === apt.clientUserId) return

	if (isSequentialIenQuicksign(apt)) {
		if (await isSessionRoomGuestForAppointment(appointmentId, userId)) return
		if (
			await isMeetingSigningParticipant(
				{ id: appointmentId, kind: apt.kind, sessionMode: apt.sessionMode },
				userId
			)
		) {
			return
		}
	}

	throw new ORPCError("FORBIDDEN", { message: "Not a party to this appointment" })
}

/**
 * Authenticated parties use once-per-day (Asia/Manila) liveness; guests keep
 * appointment-scoped passes. Accept either so lobby + IEN presence gates stay
 * consistent with the badge the UI shows.
 */
async function hasLivenessPass(userId: string, appointmentId: string): Promise<boolean> {
	if (await isDevSessionLivenessBypass(userId)) return true
	if (!(await isDailyLivenessModuleEnabled())) return true

	const today = manilaCalendarDate()
	const [daily] = await db
		.select({ id: dailyLivenessValidations.id })
		.from(dailyLivenessValidations)
		.where(
			and(
				eq(dailyLivenessValidations.userId, userId),
				eq(dailyLivenessValidations.validForDate, today),
				eq(dailyLivenessValidations.status, "pass")
			)
		)
		.limit(1)
	if (daily) return true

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

function anchorBlockedReason(anchor: {
	captured: boolean
	livenessPassed: boolean
	locationVerified: boolean
}): PresenceAnchorBlockedReason | null {
	if (!anchor.captured) return "anchor_missing"
	if (!anchor.livenessPassed) return "enp_liveness_missing"
	if (!anchor.locationVerified) return "enp_location_missing"
	return null
}

function assertEnpForAppointment(userId: string, apt: AppointmentParties): void {
	if (userId !== apt.enpUserId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Only the assigned ENP can capture the signing location anchor.",
		})
	}
	if (!appointmentSupportsIenSigning(apt)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "ENP location anchor applies only to sessions with in-person (IEN) signers.",
		})
	}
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
	const appearanceMode =
		role === "enp" ? null : await loadSignerAppearanceForPresence(appointmentId, userId)
	const enforceProximity = shouldEnforceIenProximityGate(apt.sessionMode, appearanceMode)
	const devRelaxProximity =
		env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_PROXIMITY === "true"
	if (myRow && cpRow) {
		distanceMeters = Math.round(
			calculateDistanceKm(myRow.latitude, myRow.longitude, cpRow.latitude, cpRow.longitude) * 1000
		)
		withinRadius =
			!enforceProximity || devRelaxProximity ? true : distanceMeters <= radiusMeters
	}

	const selfReady =
		self.locationVerified && self.livenessPassed && (self.fresh || sequentialIenQuicksign)

	let gateOpen: boolean
	let blockedReason: PresenceBlockedReason | null = null

	if (sequentialIenQuicksign && role !== "enp") {
		const [anchor] = await db
			.select()
			.from(sessionPresenceAnchors)
			.where(eq(sessionPresenceAnchors.appointmentId, appointmentId))
			.limit(1)

		const anchorReady = Boolean(anchor?.locationVerified && anchor.livenessPassed)
		if (myRow && anchor) {
			distanceMeters = Math.round(
				calculateDistanceKm(myRow.latitude, myRow.longitude, anchor.latitude, anchor.longitude) *
					1000
			)
			withinRadius =
				!enforceProximity || devRelaxProximity ? true : distanceMeters <= radiusMeters
		} else if (!enforceProximity) {
			withinRadius = true
		}

		const signerReady = self.locationVerified && self.livenessPassed && self.fresh
		// Remote hybrid appearance: no IEN geofence / presence capture required.
		if (!enforceProximity) {
			gateOpen = true
			withinRadius = true
		} else {
			gateOpen = signerReady && anchorReady && withinRadius === true
		}

		if (!gateOpen) {
			if (!signerReady) blockedReason = selfBlockedReason(self)
			else if (!anchor) blockedReason = "counterpart_absent"
			else if (withinRadius === false) blockedReason = "too_far"
			else blockedReason = "counterpart_absent"
		}
	} else if (!counterpartRequired) {
		gateOpen = selfReady
		if (!gateOpen) blockedReason = selfBlockedReason(self)
	} else {
		const counterpartReady = counterpart.present && counterpart.fresh
		const proximityOk = !enforceProximity || withinRadius === true
		gateOpen = selfReady && counterpartReady && proximityOk
		if (!gateOpen) {
			if (!selfReady) blockedReason = selfBlockedReason(self)
			else if (!counterpart.present) blockedReason = "counterpart_absent"
			else if (!counterpart.fresh) blockedReason = "counterpart_stale"
			else if (enforceProximity && withinRadius === false) blockedReason = "too_far"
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

export async function hasFreshEnpPresenceAnchor(appointmentId: string): Promise<boolean> {
	const [anchor] = await db
		.select({
			livenessPassed: sessionPresenceAnchors.livenessPassed,
			locationVerified: sessionPresenceAnchors.locationVerified,
		})
		.from(sessionPresenceAnchors)
		.where(eq(sessionPresenceAnchors.appointmentId, appointmentId))
		.limit(1)

	return Boolean(anchor?.locationVerified && anchor.livenessPassed)
}

@Injectable()
export class SessionPresenceService {
	private readonly log = new Logger(SessionPresenceService.name)

	async captureEnpAnchor(
		ctx: QlegalSessionContext | null,
		input: CapturePresenceAnchorInput
	): Promise<PresenceAnchorCaptureResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		const apt = await loadAppointmentParties(input.appointmentId)
		assertEnpForAppointment(ctx.userId, apt)
		const maxAccuracy = env.SESSION_GPS_MAX_ACCURACY_M

		if (input.accuracyMeters !== undefined && input.accuracyMeters > maxAccuracy) {
			this.log.warn(
				`GPS_ACCURACY_ADVISORY userId=${ctx.userId} appointmentId=${input.appointmentId} accuracy=${input.accuracyMeters}m`
			)
		}

		if (!(await hasLivenessPass(ctx.userId, input.appointmentId))) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Complete today's liveness check before capturing the ENP location anchor.",
			})
		}

		if ((await getRecentAllowedLocationAudit(ctx.userId, input.appointmentId)) === null) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Verify your location before capturing the ENP location anchor.",
			})
		}

		const now = new Date()
		await db
			.insert(sessionPresenceAnchors)
			.values({
				id: randomUUID(),
				appointmentId: input.appointmentId,
				enpUserId: ctx.userId,
				latitude: input.latitude,
				longitude: input.longitude,
				accuracyMeters: input.accuracyMeters ?? null,
				locationVerified: true,
				livenessPassed: true,
				status: "active",
				capturedAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [sessionPresenceAnchors.appointmentId],
				set: {
					enpUserId: ctx.userId,
					latitude: input.latitude,
					longitude: input.longitude,
					accuracyMeters: input.accuracyMeters ?? null,
					locationVerified: true,
					livenessPassed: true,
					status: "active",
					capturedAt: now,
					updatedAt: now,
				},
			})

		await this.emitAnchorAudit(ctx, input)
		const status = await this.getEnpAnchorStatus(ctx, input.appointmentId)
		return { ...status, captured: true }
	}

	async getEnpAnchorStatus(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<PresenceAnchorStatusResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		const apt = await loadAppointmentParties(appointmentId)
		await assertPresenceAccess(ctx.userId, apt, appointmentId)
		const [anchor] = await db
			.select()
			.from(sessionPresenceAnchors)
			.where(eq(sessionPresenceAnchors.appointmentId, appointmentId))
			.limit(1)

		const state = {
			captured: Boolean(anchor),
			livenessPassed: anchor?.livenessPassed ?? false,
			locationVerified: anchor?.locationVerified ?? false,
		}

		return {
			anchorCaptured: state.captured,
			anchorFresh: state.captured && state.livenessPassed && state.locationVerified,
			anchorCapturedAt: anchor?.capturedAt?.toISOString() ?? null,
			radiusMeters: env.SESSION_PROXIMITY_MAX_M,
			freshnessTtlMinutes: env.SESSION_PRESENCE_TTL_MIN,
			blockedReason: anchorBlockedReason(state),
		}
	}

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
			this.log.warn(
				`GPS_ACCURACY_ADVISORY userId=${ctx.userId} appointmentId=${input.appointmentId} accuracy=${input.accuracyMeters}m`
			)
		}

		const livenessOk = await hasLivenessPass(ctx.userId, input.appointmentId)
		if (!livenessOk) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Complete today's liveness check before capturing your presence.",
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

	private async emitAnchorAudit(
		ctx: QlegalSessionContext,
		input: CapturePresenceAnchorInput
	): Promise<void> {
		try {
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: ctx.userId,
				subOrgId: ctx.subOrgIds[0] ?? null,
				eventType: SESSION_PRESENCE_ANCHOR_AUDIT_EVENT,
				targetTable: "appointments",
				targetId: input.appointmentId,
				payload: {
					appointmentId: input.appointmentId,
					accuracyMeters: input.accuracyMeters ?? null,
					locationVerified: true,
					livenessPassed: true,
					radiusMeters: env.SESSION_PROXIMITY_MAX_M,
					status: "active",
				},
				occurredAt: new Date(),
			})
		} catch (error) {
			this.log.error("Failed to emit session_presence_anchor_capture audit event", error)
		}
	}
}
