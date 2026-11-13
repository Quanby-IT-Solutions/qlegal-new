import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq } from "drizzle-orm"

import {
	appointmentSupportsIenSigning,
	type CapturePresenceAnchorInput,
	type CapturePresenceInput,
	type PresenceAnchorBlockedReason,
	type PresenceAnchorCaptureResult,
	type PresenceAnchorStatusResult,
	type PresenceBlockedReason,
	type PresenceCaptureResult,
	type PresenceStatusResult,
} from "@repo/contracts"
import {
	appointments,
	auditEvents,
	dailyLivenessValidations,
	livenessValidations,
	sessionPresenceAnchors,
	sessionPresenceCaptures,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env } from "@/config/env.config"

import { isDevSessionLivenessBypass } from "./lib/is-dev-session-liveness-bypass"
import { isIenQuicksignWitnessOnAppointment } from "./lib/is-ien-quicksign-witness"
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

/** ENP, principal (client), or IEN QuickSign witness may use the presence gate. */
async function assertPresenceAccess(
	userId: string,
	apt: AppointmentParties,
	appointmentId: string
): Promise<void> {
	if (userId === apt.enpUserId || userId === apt.clientUserId) return

	if (isSequentialIenQuicksign(apt)) {
		if (await isSessionRoomGuestForAppointment(appointmentId, userId)) return
		if (await isIenQuicksignWitnessOnAppointment({ id: appointmentId, ...apt }, userId)) {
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

	// Liveness is read live too, because a user whose location capture failed has no row at all.
	const livenessPassed =
		(myRow?.livenessPassed ?? false) || (await hasLivenessPass(userId, appointmentId))
	const self: SelfState = {
		captured: !!myRow,
		fresh: isFresh(myRow?.capturedAt, ttlMs),
		locationVerified: myRow?.locationVerified ?? false,
		livenessPassed,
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

	// Proximity is information only: it is computed and recorded, but it never closes the gate.
	// For sequential IEN signers the distance is measured against the ENP anchor.
	if (sequentialIenQuicksign && role !== "enp") {
		const [anchor] = await db
			.select()
			.from(sessionPresenceAnchors)
			.where(eq(sessionPresenceAnchors.appointmentId, appointmentId))
			.limit(1)
		if (myRow && anchor) {
			distanceMeters = Math.round(
				calculateDistanceKm(myRow.latitude, myRow.longitude, anchor.latitude, anchor.longitude) *
					1000
			)
			withinRadius = devRelaxProximity ? true : distanceMeters <= radiusMeters
		}
	}

	// The gate opens on liveness alone: a captured location (or its absence, distance, or a
	// missing counterpart) never blocks signing.
	const gateOpen = self.livenessPassed
	const blockedReason: PresenceBlockedReason | null = gateOpen ? null : "liveness_missing"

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

/** True when this user has captured presence with a liveness pass at least once for the appointment. */
export async function hasCapturedInPersonPresence(
	userId: string,
	appointmentId: string
): Promise<boolean> {
	const [row] = await db
		.select({
			livenessPassed: sessionPresenceCaptures.livenessPassed,
		})
		.from(sessionPresenceCaptures)
		.where(
			and(
				eq(sessionPresenceCaptures.appointmentId, appointmentId),
				eq(sessionPresenceCaptures.userId, userId)
			)
		)
		.limit(1)
	return Boolean(row?.livenessPassed)
}

/**
 * Whether the appointment's ENP has passed liveness. Replaces the old "fresh location anchor"
 * requirement: the anchor is still captured in the background, but only liveness gates signing.
 */
export async function hasEnpLivenessForAppointment(appointmentId: string): Promise<boolean> {
	const apt = await loadAppointmentParties(appointmentId)
	if (!apt.enpUserId) return false
	return hasLivenessPass(apt.enpUserId, appointmentId)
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

		// Neither liveness nor a verified location is required to save the anchor: it is recorded
		// as captured, with both flags reflecting what is actually known, and never blocks the ENP.
		const livenessPassed = await hasLivenessPass(ctx.userId, input.appointmentId)
		const locationVerified =
			(await getRecentAllowedLocationAudit(ctx.userId, input.appointmentId)) !== null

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
				locationVerified,
				livenessPassed,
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
					locationVerified,
					livenessPassed,
					status: "active",
					capturedAt: now,
					updatedAt: now,
				},
			})

		await this.emitAnchorAudit(ctx, input, { locationVerified, livenessPassed })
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

		// Capturing is best-effort data collection: neither liveness nor a verified location is
		// required to save it, and the flags below record what is actually known.
		const livenessOk = await hasLivenessPass(ctx.userId, input.appointmentId)
		const locationOk =
			(await getRecentAllowedLocationAudit(ctx.userId, input.appointmentId)) !== null

		const now = new Date()
		const values = {
			role,
			latitude: input.latitude,
			longitude: input.longitude,
			accuracyMeters: input.accuracyMeters ?? null,
			locationVerified: locationOk,
			livenessPassed: livenessOk,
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
		input: CapturePresenceAnchorInput,
		flags: { locationVerified: boolean; livenessPassed: boolean }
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
					locationVerified: flags.locationVerified,
					livenessPassed: flags.livenessPassed,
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
