import { Injectable, Logger } from "@nestjs/common"
import { createHash, randomUUID, timingSafeEqual } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	appointments,
	clientProfiles,
	commissionHearingOppositions,
	commissionHearingRooms,
	dailyLivenessValidations,
	enpCommissionApplications,
	enpProfiles,
	hypervergeTransactions,
	livenessValidations,
	sessionRoomGuests,
	sessionRooms,
	subOrgs,
	users,
} from "@repo/db/schema"

import { sleepMs } from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import {
	HypervergeKycLogsService,
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	pickBestFaceImageUrlFromLogs,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	HypervergeLivenessService,
	isSparseFailDecision,
	type LivenessDecisionResult,
} from "@/services/hyperverge/hyperverge-liveness.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import type { QlegalRole, QlegalSessionContext } from "@/common/session/qlegal-session.types"
import type { V1Outputs } from "@/config/contract-types"
import { env, publicAppUrl } from "@/config/env.config"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { applyLivenessDecisionFromHypervergeOutput } from "@/modules/v1/onboarding/lib/apply-liveness-from-hyperverge-output"
import { isDevSessionLivenessBypass } from "@/modules/v1/sessions/lib/is-dev-session-liveness-bypass"
import { isIenQuicksignWitnessOnAppointment } from "@/modules/v1/sessions/lib/is-ien-quicksign-witness"
import { manilaCalendarDate } from "@/modules/v1/sessions/lib/manila-calendar-date"

type StartDto = V1Outputs["session"]["startHostedLiveness"]
type StatusDto = V1Outputs["session"]["getSessionLivenessStatus"]
type CompleteDto = V1Outputs["session"]["completeSessionLiveness"]

type ReferenceLookup = {
	image: string | null
	/** A KYC transaction exists but HyperVerge could not be read (rate limit, network, 5xx). */
	lookupFailed: boolean
}

const REFERENCE_FETCH_RETRY_DELAYS_MS = [0, 1500] as const

const REFERENCE_LOOKUP_FAILED_MESSAGE =
	"We couldn't load your identity verification photo from our ID provider right now. Please try again in a minute."

function webAppBaseUrl(): string {
	return env.CORS_ORIGINS.split(",")[0]?.trim() || "http://localhost:3001"
}

function generateLivenessTransactionId(userId: string): string {
	return `liveness_${userId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`.toUpperCase()
}

function sha256Hex(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
}

function stripDataUrlPrefix(base64OrDataUrl: string): string {
	if (base64OrDataUrl.startsWith("data:")) {
		const parts = base64OrDataUrl.split(",")
		return parts[1] ?? base64OrDataUrl
	}
	return base64OrDataUrl
}

function sanitizeDecision(
	rawDecision: LivenessDecisionResult | null | undefined
): LivenessDecisionResult | null {
	if (
		!rawDecision ||
		typeof rawDecision !== "object" ||
		typeof rawDecision.message !== "string" ||
		typeof rawDecision.isApproved !== "boolean"
	) {
		return null
	}

	return {
		isLive: Boolean(rawDecision.isLive),
		actionPassed: Boolean(rawDecision.actionPassed),
		isApproved: Boolean(rawDecision.isApproved),
		message: rawDecision.message,
		qualityIssues: Array.isArray(rawDecision.qualityIssues)
			? rawDecision.qualityIssues.filter((v): v is string => typeof v === "string")
			: [],
		liveFaceValue:
			rawDecision.liveFaceValue === "yes" || rawDecision.liveFaceValue === "no"
				? rawDecision.liveFaceValue
				: ("unknown" as const),
		summaryAction:
			rawDecision.summaryAction === "pass" || rawDecision.summaryAction === "fail"
				? rawDecision.summaryAction
				: ("unknown" as const),
	}
}

@Injectable()
export class SessionLivenessService {
	private readonly logger = new Logger(SessionLivenessService.name)

	constructor(
		private readonly hypervergeLiveness: HypervergeLivenessService,
		private readonly hypervergeKycLogs: HypervergeKycLogsService
	) {}

	private async assertLobbyLivenessAccess(
		userId: string,
		appointmentId: string,
		guestInviteToken?: string,
		role?: QlegalRole,
		subOrgIds: string[] = []
	) {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (apt.clientUserId === userId || apt.enpUserId === userId) return apt

		if (apt.kind === "commission_hearing") {
			const [hearingParty] = await db
				.select({
					enaUserId: commissionHearingRooms.enaUserId,
					applicantUserId: commissionHearingRooms.applicantUserId,
					subOrgId: enpCommissionApplications.subOrgId,
				})
				.from(enpCommissionApplications)
				.innerJoin(
					commissionHearingRooms,
					eq(commissionHearingRooms.applicationId, enpCommissionApplications.id)
				)
				.where(eq(enpCommissionApplications.summaryHearingAppointmentId, appointmentId))
				.limit(1)
			if (
				hearingParty &&
				(hearingParty.enaUserId === userId || hearingParty.applicantUserId === userId)
			) {
				return apt
			}

			const access = await this.resolveHearingAdminAccess(userId, role, subOrgIds)

			// Any ENA-capable admin may complete lobby checks for a commission hearing they can review.
			if (access.role === "admin" || access.role === "super_admin") {
				if (hearingParty) return apt
			}
			if (
				access.role === "sub_org_admin" &&
				hearingParty &&
				access.subOrgIds.includes(hearingParty.subOrgId)
			) {
				return apt
			}

			const [oppositor] = await db
				.select({ id: commissionHearingOppositions.id })
				.from(commissionHearingOppositions)
				.innerJoin(
					commissionHearingRooms,
					eq(commissionHearingRooms.id, commissionHearingOppositions.hearingRoomId)
				)
				.innerJoin(
					enpCommissionApplications,
					eq(enpCommissionApplications.id, commissionHearingRooms.applicationId)
				)
				.where(
					and(
						eq(enpCommissionApplications.summaryHearingAppointmentId, appointmentId),
						eq(commissionHearingOppositions.oppositorUserId, userId)
					)
				)
				.limit(1)
			if (oppositor) return apt
		}

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (room) {
			const [guest] = await db
				.select({ userId: sessionRoomGuests.userId })
				.from(sessionRoomGuests)
				.where(
					and(eq(sessionRoomGuests.sessionRoomId, room.id), eq(sessionRoomGuests.userId, userId))
				)
				.limit(1)
			if (guest) return apt
		}

		const token = guestInviteToken?.trim()
		if (token && room) {
			const ok = await this.verifyGuestInviteToken(room.id, token)
			if (ok) return apt
		}

		// IEN witnesses complete liveness on the sign page without joining a LiveKit room.
		if (await isIenQuicksignWitnessOnAppointment(apt, userId)) return apt

		throw new ORPCError("FORBIDDEN", { message: "You cannot access this appointment" })
	}

	/**
	 * When oRPC omits hydrated `qlegal`, controllers may pass role "none".
	 * Re-read platform_role so ENA-capable admins can still run lobby checks.
	 */
	private async resolveHearingAdminAccess(
		userId: string,
		role?: QlegalRole,
		subOrgIds: string[] = []
	): Promise<{ role: QlegalRole; subOrgIds: string[] }> {
		if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
			return { role, subOrgIds }
		}

		const [userRow] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const platformRole = userRow?.platformRole
		if (
			platformRole !== "admin" &&
			platformRole !== "super_admin" &&
			platformRole !== "sub_org_admin"
		) {
			return { role: role ?? "none", subOrgIds }
		}

		if (platformRole !== "sub_org_admin") {
			return { role: platformRole, subOrgIds }
		}

		if (subOrgIds.length > 0) {
			return { role: platformRole, subOrgIds }
		}

		const owned = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.ownerId, userId), isNull(subOrgs.deletedAt)))
		return { role: platformRole, subOrgIds: owned.map(row => row.id) }
	}

	private async verifyGuestInviteToken(sessionRoomId: string, plaintext: string): Promise<boolean> {
		const [room] = await db
			.select({
				hash: sessionRooms.guestInviteTokenHash,
				exp: sessionRooms.guestInviteExpiresAt,
			})
			.from(sessionRooms)
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)
		if (!room?.hash || !room.exp) return false
		if (room.exp.getTime() < Date.now()) return false
		const hash = sha256Hex(plaintext)
		const a = Buffer.from(room.hash, "hex")
		const b = Buffer.from(hash, "hex")
		return a.length === b.length && timingSafeEqual(a, b)
	}

	private isIdentityVerified(
		enp: typeof enpProfiles.$inferSelect | undefined,
		client: typeof clientProfiles.$inferSelect | undefined
	): boolean {
		return enp?.identityStatus === "verified" || client?.identityStatus === "verified"
	}

	/** Dedupe-enrolled UID on a verified profile; when set, liveness uses face auth instead of inputImage. */
	private faceAuthUid(
		enp: typeof enpProfiles.$inferSelect | undefined,
		client: typeof clientProfiles.$inferSelect | undefined
	): string | null {
		for (const profile of [enp, client]) {
			if (
				profile?.identityStatus === "verified" &&
				profile.hypervergeDedupeEnrolledAt &&
				profile.hypervergeDedupeUid?.trim()
			) {
				return profile.hypervergeDedupeUid.trim()
			}
		}
		return null
	}

	private async loadFaceAuthUid(userId: string): Promise<string | null> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		return this.faceAuthUid(enp, client)
	}

	private async hasSuccessfulHyperverge(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: hypervergeTransactions.id })
			.from(hypervergeTransactions)
			.where(
				and(eq(hypervergeTransactions.userId, userId), eq(hypervergeTransactions.status, "success"))
			)
			.orderBy(desc(hypervergeTransactions.createdAt))
			.limit(1)
		return !!row
	}

	private async fetchReferenceFromTransaction(hvTransactionId: string): Promise<ReferenceLookup> {
		let lookupFailed = false
		for (const [attempt, delay] of REFERENCE_FETCH_RETRY_DELAYS_MS.entries()) {
			if (delay > 0) await sleepMs(delay)
			try {
				const logs = await this.hypervergeKycLogs.getKycLogs(hvTransactionId, {
					fresh: attempt > 0,
				})
				const url = pickBestFaceImageUrlFromLogs(logs)
				if (!url) return { image: null, lookupFailed: false }
				const dataUrl = await this.hypervergeKycLogs.fetchImageUrlAsDataUrl(url)
				if (dataUrl) return { image: stripDataUrlPrefix(dataUrl), lookupFailed: false }
				lookupFailed = true
				this.logger.warn(
					`Could not download KYC reference image for ${hvTransactionId} (attempt ${attempt + 1})`
				)
			} catch (e) {
				if (e instanceof HypervergeTransactionNotFoundError) {
					return { image: null, lookupFailed: false }
				}
				if (e instanceof HypervergeRateLimitError) {
					this.logger.warn(`KYC reference lookup rate limited for ${hvTransactionId}`)
					return { image: null, lookupFailed: true }
				}
				lookupFailed = true
				this.logger.warn(
					`Could not fetch KYC reference image for ${hvTransactionId} (attempt ${attempt + 1}): ${String(e)}`
				)
			}
		}
		return { image: null, lookupFailed }
	}

	/** KYC face reference for workflow_liveness face-match (inputImage), when available. */
	private async resolveReferenceInputImage(userId: string): Promise<ReferenceLookup> {
		await expireIdentityIfNeeded(userId)
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)

		if (!this.isIdentityVerified(enp, client)) return { image: null, lookupFailed: false }

		const tried = new Set<string>()
		let lookupFailed = false
		const tryTransaction = async (hvTransactionId: string): Promise<string | null> => {
			if (tried.has(hvTransactionId)) return null
			tried.add(hvTransactionId)
			const ref = await this.fetchReferenceFromTransaction(hvTransactionId)
			if (ref.lookupFailed) lookupFailed = true
			return ref.image
		}

		const profileTxnIds = [
			...new Set(
				[enp?.latestHypervergeTxnId, client?.latestHypervergeTxnId].filter((id): id is string =>
					Boolean(id)
				)
			),
		]
		for (const profileTxnId of profileTxnIds) {
			const [row] = await db
				.select({ hvTransactionId: hypervergeTransactions.hvTransactionId })
				.from(hypervergeTransactions)
				.where(eq(hypervergeTransactions.id, profileTxnId))
				.limit(1)
			if (row?.hvTransactionId) {
				const image = await tryTransaction(row.hvTransactionId)
				if (image) return { image, lookupFailed: false }
			}
		}

		const recentTxns = await db
			.select()
			.from(hypervergeTransactions)
			.where(
				and(eq(hypervergeTransactions.userId, userId), eq(hypervergeTransactions.status, "success"))
			)
			.orderBy(desc(hypervergeTransactions.createdAt))
			.limit(15)

		for (const txn of recentTxns) {
			if (!txn.hvTransactionId) continue
			if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) continue
			const image = await tryTransaction(txn.hvTransactionId)
			if (image) return { image, lookupFailed: false }
		}

		return { image: null, lookupFailed }
	}

	private selfieOnlyAttemptConfig(
		base: Parameters<HypervergeLivenessService["startHostedWorkflow"]>[0]
	): Parameters<HypervergeLivenessService["startHostedWorkflow"]>[0] {
		const { inputs: _inputs, ...rest } = base
		return {
			...rest,
			validateWorkflowInputs: "no",
			allowEmptyWorkflowInputs: "yes",
		}
	}

	private async launchHostedWorkflow(
		attemptConfig: Parameters<HypervergeLivenessService["startHostedWorkflow"]>[0],
		opts: { inputsRequired?: boolean } = {}
	): Promise<string> {
		const attempts: Parameters<HypervergeLivenessService["startHostedWorkflow"]>[0][] = [
			attemptConfig,
		]
		// Face auth without the enrolled UID has nothing to compare against — never retry input-less.
		if (attemptConfig.inputs && !opts.inputsRequired) {
			attempts.push(this.selfieOnlyAttemptConfig(attemptConfig))
		}

		let lastError: unknown
		for (const config of attempts) {
			try {
				const result = await this.hypervergeLiveness.startHostedWorkflow(config)
				const startUrl = result.result?.startKycUrl
				if (startUrl) return startUrl
			} catch (e) {
				lastError = e
				const msg = e instanceof Error ? e.message : String(e)
				const lower = msg.toLowerCase()
				if (lower.includes("rate limit")) throw e
				const inputRelated =
					lower.includes("input") ||
					lower.includes("workflow inputs") ||
					lower.includes("unexpected")
				if (!inputRelated) throw e
			}
		}
		if (lastError) throw lastError
		throw new Error("No startKycUrl returned from HyperVerge")
	}

	async hasDailyLivenessPass(userId: string): Promise<boolean> {
		if (await isDevSessionLivenessBypass(userId)) return true
		const today = manilaCalendarDate()
		const [row] = await db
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
		return !!row
	}

	async getDailyLivenessStatus(userId: string): Promise<StatusDto> {
		if (await isDevSessionLivenessBypass(userId)) {
			return {
				isVerified: true,
				verifiedAt: new Date().toISOString(),
				transactionId: "DEV_LIVENESS_BYPASS",
				decision: null,
			}
		}

		const today = manilaCalendarDate()
		const [row] = await db
			.select()
			.from(dailyLivenessValidations)
			.where(
				and(
					eq(dailyLivenessValidations.userId, userId),
					eq(dailyLivenessValidations.validForDate, today),
					inArray(dailyLivenessValidations.status, ["pass", "fail"])
				)
			)
			.orderBy(desc(dailyLivenessValidations.createdAt))
			.limit(1)

		const isVerified = row?.status === "pass"
		let rawDecision = row?.decisionJson as LivenessDecisionResult | null | undefined

		if (row?.transactionId && isSparseFailDecision(sanitizeDecision(rawDecision))) {
			try {
				await applyLivenessDecisionFromHypervergeOutput(
					{ liveness: this.hypervergeLiveness },
					row.transactionId
				)
				const [updated] = await db
					.select()
					.from(dailyLivenessValidations)
					.where(eq(dailyLivenessValidations.id, row.id))
					.limit(1)
				rawDecision = updated?.decisionJson as LivenessDecisionResult | null | undefined
			} catch (e) {
				this.logger.warn(
					`Could not refresh sparse daily liveness decision for ${row.transactionId}: ${
						e instanceof Error ? e.message : String(e)
					}`
				)
			}
		}

		return {
			isVerified,
			verifiedAt: isVerified ? (row?.createdAt?.toISOString() ?? null) : null,
			transactionId: row?.transactionId ?? null,
			decision: sanitizeDecision(rawDecision),
		}
	}

	private async insertDailyLivenessRow(values: {
		userId: string
		validForDate: string
		transactionId: string
		status: "pending" | "pass" | "fail"
		decisionJson?: LivenessDecisionResult | null
		errorMessage?: string | null
	}): Promise<void> {
		const now = new Date()
		try {
			await db.insert(dailyLivenessValidations).values({
				id: randomUUID(),
				userId: values.userId,
				validForDate: values.validForDate,
				transactionId: values.transactionId,
				status: values.status,
				attemptNumber: 1,
				decisionJson: values.decisionJson ?? null,
				errorMessage: values.errorMessage ?? null,
				createdAt: now,
				updatedAt: now,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("daily_liveness_validations") || msg.includes("does not exist")) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message:
						"Daily liveness is not set up in the database yet. Run `pnpm db:push` from the repo root, then restart the API.",
				})
			}
			throw e
		}
	}

	/**
	 * Commission-hearing ENA hosts without KYC face: record today's daily pass instead of
	 * launching a broken HyperVerge face-match session.
	 */
	private async maybeHearingHostDailyAutoPass(
		userId: string,
		appointmentId: string
	): Promise<StartDto | null> {
		const [apt] = await db
			.select({ kind: appointments.kind })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (apt?.kind !== "commission_hearing") return null
		if (await this.loadFaceAuthUid(userId)) return null

		const [user] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const platformIdentityAllowed =
			user?.platformRole === "admin" ||
			user?.platformRole === "super_admin" ||
			user?.platformRole === "sub_org_admin"
		if (!platformIdentityAllowed) return null

		const reference = await this.resolveReferenceInputImage(userId)
		if (reference.image || reference.lookupFailed) return null

		const transactionId = generateLivenessTransactionId(userId)
		const today = manilaCalendarDate()
		const decision: LivenessDecisionResult = {
			isLive: true,
			actionPassed: true,
			isApproved: true,
			message:
				"Commission hearing host verified via authenticated platform-admin session (no KYC face reference for HyperVerge face-match).",
			qualityIssues: [],
			liveFaceValue: "unknown",
			summaryAction: "pass",
		}
		await this.insertDailyLivenessRow({
			userId,
			validForDate: today,
			transactionId,
			status: "pass",
			decisionJson: decision,
		})
		this.logger.log(
			`Hearing host daily liveness auto-pass userId=${userId} appointmentId=${appointmentId} date=${today}`
		)
		return {
			redirectUrl: null,
			transactionId,
			workflowId: "commission_hearing_host",
			alreadyVerified: true,
		}
	}

	private async insertPendingSessionLivenessRow(args: {
		userId: string
		appointmentId: string
		transactionId: string
		now: Date
	}): Promise<void> {
		try {
			await db.insert(livenessValidations).values({
				id: randomUUID(),
				userId: args.userId,
				appointmentId: args.appointmentId,
				transactionId: args.transactionId,
				status: "pending",
				attemptNumber: 1,
				createdAt: args.now,
				updatedAt: args.now,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.includes("liveness_validations") || msg.includes("does not exist")) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message:
						"Session liveness is not set up in the database yet. Run `pnpm db:push` from the repo root, then restart the API.",
				})
			}
			throw e
		}
	}

	private async insertLivenessHypervergeTransaction(args: {
		userId: string
		transactionId: string
		workflowId: string
		workflowKind?: "liveness" | "faceauth"
		faceAuthUid?: string
	}): Promise<void> {
		const now = new Date()
		await db.insert(hypervergeTransactions).values({
			userId: args.userId,
			hvTransactionId: args.transactionId,
			status: "started",
			rawResponseJson: {
				workflowKind: args.workflowKind ?? "liveness",
				workflowId: args.workflowId,
				...(args.faceAuthUid ? { faceAuthUid: args.faceAuthUid } : {}),
			},
			createdAt: now,
			updatedAt: now,
		})
	}

	async startDailyLiveness(userId: string, returnPath?: string): Promise<StartDto> {
		if (await isDevSessionLivenessBypass(userId)) {
			const transactionId = generateLivenessTransactionId(userId)
			this.logger.log(`Dev daily liveness bypass (start) userId=${userId}`)
			return {
				redirectUrl: null,
				transactionId,
				workflowId: "dev_liveness_bypass",
				alreadyVerified: true,
			}
		}

		if (await this.hasDailyLivenessPass(userId)) {
			const status = await this.getDailyLivenessStatus(userId)
			return {
				redirectUrl: null,
				transactionId: status.transactionId ?? generateLivenessTransactionId(userId),
				workflowId: "daily_liveness",
				alreadyVerified: true,
			}
		}

		const transactionId = generateLivenessTransactionId(userId)
		const today = manilaCalendarDate()
		const safeReturnPath = returnPath?.startsWith("/") ? returnPath : "/profile?focus=liveness"
		const returnUrl = `${webAppBaseUrl()}${safeReturnPath}`
		const callbackParams = new URLSearchParams({
			redirect: returnUrl,
			daily: "1",
		})
		const callbackUrl = `${webAppBaseUrl()}/appointments/liveness/callback?${callbackParams.toString()}`

		await expireIdentityIfNeeded(userId)
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const [user] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const platformIdentityAllowed =
			user?.platformRole === "admin" ||
			user?.platformRole === "super_admin" ||
			user?.platformRole === "sub_org_admin"
		const identityVerified = platformIdentityAllowed || this.isIdentityVerified(enp, client)
		if (!identityVerified) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message:
					"Complete identity verification on your Profile first, then run today's liveness check.",
			})
		}

		const faceAuthUid = this.faceAuthUid(enp, client)
		if (faceAuthUid) {
			await this.insertDailyLivenessRow({
				userId,
				validForDate: today,
				transactionId,
				status: "pending",
			})
			const workflowId = this.hypervergeLiveness.faceAuthWorkflowId()
			await this.insertLivenessHypervergeTransaction({
				userId,
				transactionId,
				workflowId,
				workflowKind: "faceauth",
				faceAuthUid,
			})
			let startUrl: string
			try {
				startUrl = await this.launchHostedWorkflow(
					{
						workflowId,
						transactionId,
						redirectUrl: callbackUrl,
						forceLaunchSDK: "yes",
						validateWorkflowInputs: "yes",
						inputs: this.hypervergeLiveness.faceAuthInputs(faceAuthUid),
					},
					{ inputsRequired: true }
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: msg || "Failed to start HyperVerge face authentication workflow",
				})
			}
			return { redirectUrl: startUrl, transactionId, workflowId, alreadyVerified: false }
		}

		const reference = await this.resolveReferenceInputImage(userId)
		let referenceImage = reference.image
		if (referenceImage && referenceImage.length > 1_500_000) {
			this.logger.warn(
				`Dropping oversized KYC face reference for user ${userId} (${referenceImage.length} chars)`
			)
			referenceImage = null
		}

		if (!referenceImage) {
			if (reference.lookupFailed) {
				throw new ORPCError("SERVICE_UNAVAILABLE", { message: REFERENCE_LOOKUP_FAILED_MESSAGE })
			}
			throw new ORPCError("PRECONDITION_FAILED", {
				message:
					"We couldn't find a face photo from your identity verification. Run identity verification again on your Profile, then try today's liveness check.",
			})
		}

		await this.insertDailyLivenessRow({
			userId,
			validForDate: today,
			transactionId,
			status: "pending",
		})

		const workflowId = this.hypervergeLiveness.livenessWorkflowId()
		await this.insertLivenessHypervergeTransaction({
			userId,
			transactionId,
			workflowId,
		})
		let startUrl: string
		try {
			startUrl = await this.launchHostedWorkflow({
				workflowId,
				transactionId,
				redirectUrl: callbackUrl,
				forceLaunchSDK: "yes",
				validateWorkflowInputs: "yes",
				allowEmptyWorkflowInputs: "yes",
				inputs: { inputImage: referenceImage },
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: msg || "Failed to start HyperVerge liveness workflow",
			})
		}

		return { redirectUrl: startUrl, transactionId, workflowId, alreadyVerified: false }
	}

	/**
	 * Prefer a rich DB decision (usually from Results webhook + Logs).
	 * If still sparse/pending, call Output/Logs once — including when the webhook
	 * has not arrived yet (local / delayed delivery fallback).
	 */
	private async resolveLivenessCompleteFromDb(args: {
		transactionId: string
		row: {
			id: string
			status: string
			decisionJson: unknown
		}
		scope: "daily" | "session"
	}): Promise<CompleteDto | null> {
		const tid = args.transactionId.trim()
		const existingDecision = args.row.decisionJson as LivenessDecisionResult | null
		if (
			(args.row.status === "pass" || args.row.status === "fail") &&
			existingDecision &&
			!isSparseFailDecision(existingDecision)
		) {
			return {
				transactionId: tid,
				status: existingDecision.isApproved ? "VERIFIED" : "REJECTED",
				decision: existingDecision,
			}
		}

		try {
			await applyLivenessDecisionFromHypervergeOutput({ liveness: this.hypervergeLiveness }, tid)
		} catch (e) {
			this.logger.warn(
				`Liveness Output/Logs enrich failed for ${tid}: ${e instanceof Error ? e.message : String(e)}`
			)
			return null
		}

		if (args.scope === "daily") {
			const [updated] = await db
				.select()
				.from(dailyLivenessValidations)
				.where(eq(dailyLivenessValidations.id, args.row.id))
				.limit(1)
			const decision = updated?.decisionJson as LivenessDecisionResult | null
			if (
				updated &&
				(updated.status === "pass" || updated.status === "fail") &&
				decision &&
				!isSparseFailDecision(decision)
			) {
				return {
					transactionId: tid,
					status: decision.isApproved ? "VERIFIED" : "REJECTED",
					decision,
				}
			}
		} else {
			const [updated] = await db
				.select()
				.from(livenessValidations)
				.where(eq(livenessValidations.id, args.row.id))
				.limit(1)
			const decision = updated?.decisionJson as LivenessDecisionResult | null
			if (
				updated &&
				(updated.status === "pass" || updated.status === "fail") &&
				decision &&
				!isSparseFailDecision(decision)
			) {
				return {
					transactionId: tid,
					status: decision.isApproved ? "VERIFIED" : "REJECTED",
					decision,
				}
			}
		}

		return null
	}

	async completeDailyLiveness(userId: string, transactionId: string): Promise<CompleteDto> {
		const tid = transactionId.trim()
		const [existing] = await db
			.select()
			.from(dailyLivenessValidations)
			.where(
				and(
					eq(dailyLivenessValidations.userId, userId),
					eq(dailyLivenessValidations.transactionId, tid)
				)
			)
			.limit(1)

		if (!existing) {
			throw new ORPCError("NOT_FOUND", { message: "Unknown daily liveness transaction" })
		}

		const ready = await this.resolveLivenessCompleteFromDb({
			transactionId: tid,
			row: existing,
			scope: "daily",
		})
		if (ready) return ready

		return {
			transactionId: tid,
			status: "PENDING",
			decision: null,
		}
	}

	async startHostedLiveness(
		userId: string,
		appointmentId: string,
		guestInviteToken?: string,
		returnShell: "site" | "admin" = "site",
		returnPathOverride?: string,
		access?: Pick<QlegalSessionContext, "role" | "subOrgIds">
	): Promise<StartDto> {
		const trimmedGuest = guestInviteToken?.trim()

		/** Non-guest parties use once-per-day profile liveness (Asia/Manila). */
		if (!trimmedGuest) {
			await this.assertLobbyLivenessAccess(
				userId,
				appointmentId,
				undefined,
				access?.role,
				access?.subOrgIds
			)

			if (await isDevSessionLivenessBypass(userId)) {
				const transactionId = generateLivenessTransactionId(userId)
				this.logger.log(
					`Dev liveness bypass (start) userId=${userId} appointmentId=${appointmentId}`
				)
				return {
					redirectUrl: null,
					transactionId,
					workflowId: "dev_liveness_bypass",
					alreadyVerified: true,
				}
			}

			if (await this.hasDailyLivenessPass(userId)) {
				const status = await this.getDailyLivenessStatus(userId)
				return {
					redirectUrl: null,
					transactionId: status.transactionId ?? generateLivenessTransactionId(userId),
					workflowId: "daily_liveness",
					alreadyVerified: true,
				}
			}

			const autoPass = await this.maybeHearingHostDailyAutoPass(userId, appointmentId)
			if (autoPass) return autoPass

			const lobbyPath =
				returnShell === "admin"
					? `/admin/appointments/${appointmentId}/lobby`
					: `/appointments/${appointmentId}/lobby`
			const safeReturnPath = returnPathOverride?.startsWith("/") ? returnPathOverride : lobbyPath
			return this.startDailyLiveness(userId, safeReturnPath)
		}

		const apt = await this.assertLobbyLivenessAccess(
			userId,
			appointmentId,
			trimmedGuest,
			access?.role,
			access?.subOrgIds
		)

		if (await isDevSessionLivenessBypass(userId)) {
			const transactionId = generateLivenessTransactionId(userId)
			this.logger.log(`Dev liveness bypass (start) userId=${userId} appointmentId=${appointmentId}`)
			return {
				redirectUrl: null,
				transactionId,
				workflowId: "dev_liveness_bypass",
				alreadyVerified: true,
			}
		}

		const transactionId = generateLivenessTransactionId(userId)
		const returnParams = new URLSearchParams()
		returnParams.set("guest", trimmedGuest)
		const returnQuery = returnParams.toString()
		const returnPath = `${publicAppUrl().replace(/\/$/, "")}/appointments/${appointmentId}/meeting${returnQuery ? `?${returnQuery}` : ""}`
		const callbackParams = new URLSearchParams({
			redirect: returnPath,
			appointmentId,
		})
		callbackParams.set("guest", trimmedGuest)
		const callbackUrl = `${webAppBaseUrl()}/appointments/liveness/callback?${callbackParams.toString()}`

		await expireIdentityIfNeeded(userId)
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const [user] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const platformIdentityAllowed =
			user?.platformRole === "admin" ||
			user?.platformRole === "super_admin" ||
			user?.platformRole === "sub_org_admin"
		const identityVerified = platformIdentityAllowed || this.isIdentityVerified(enp, client)
		const guestKycComplete = trimmedGuest ? await this.hasSuccessfulHyperverge(userId) : false
		if (!identityVerified && !(trimmedGuest && guestKycComplete)) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: trimmedGuest
					? "Complete identity verification (government ID) in this session first, then run the liveness check."
					: "Complete identity verification on your Profile first, then run the session liveness check.",
			})
		}

		const faceAuthUid = this.faceAuthUid(enp, client)
		if (faceAuthUid) {
			const workflowId = this.hypervergeLiveness.faceAuthWorkflowId()
			await this.insertPendingSessionLivenessRow({
				userId,
				appointmentId,
				transactionId,
				now: new Date(),
			})
			await this.insertLivenessHypervergeTransaction({
				userId,
				transactionId,
				workflowId,
				workflowKind: "faceauth",
				faceAuthUid,
			})
			let startUrl: string
			try {
				startUrl = await this.launchHostedWorkflow(
					{
						workflowId,
						transactionId,
						redirectUrl: callbackUrl,
						forceLaunchSDK: "yes",
						validateWorkflowInputs: "yes",
						inputs: this.hypervergeLiveness.faceAuthInputs(faceAuthUid),
					},
					{ inputsRequired: true }
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: msg || "Failed to start HyperVerge face authentication workflow",
				})
			}
			return { redirectUrl: startUrl, transactionId, workflowId, alreadyVerified: false }
		}

		const reference = await this.resolveReferenceInputImage(userId)
		let referenceImage = reference.image
		// Oversized base64 face refs can make HyperVerge hosted link-kyc crash mid-launch.
		if (referenceImage && referenceImage.length > 1_500_000) {
			this.logger.warn(
				`Dropping oversized KYC face reference for user ${userId} (${referenceImage.length} chars)`
			)
			referenceImage = null
		}

		const now = new Date()
		const workflowId = this.hypervergeLiveness.livenessWorkflowId()

		/**
		 * workflow_liveness is a face-match flow that needs `inputImage`. Starting link-kyc
		 * without it still returns a URL, but HyperVerge then shows "Unexpected error".
		 * Commission-hearing ENA hosts are platform admins who often have no KYC face on file —
		 * record an authenticated-host pass instead of opening a broken hosted session.
		 */
		if (!referenceImage) {
			if (reference.lookupFailed) {
				throw new ORPCError("SERVICE_UNAVAILABLE", { message: REFERENCE_LOOKUP_FAILED_MESSAGE })
			}
			if (platformIdentityAllowed && apt.kind === "commission_hearing") {
				const decision: LivenessDecisionResult = {
					isLive: true,
					actionPassed: true,
					isApproved: true,
					message:
						"Commission hearing host verified via authenticated platform-admin session (no KYC face reference for HyperVerge face-match).",
					qualityIssues: [],
					liveFaceValue: "unknown",
					summaryAction: "pass",
				}
				try {
					await db.insert(livenessValidations).values({
						id: randomUUID(),
						userId,
						appointmentId,
						transactionId,
						status: "pass",
						attemptNumber: 1,
						decisionJson: decision,
						errorMessage: null,
						createdAt: now,
						updatedAt: now,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					if (msg.includes("liveness_validations") || msg.includes("does not exist")) {
						throw new ORPCError("INTERNAL_SERVER_ERROR", {
							message:
								"Session liveness is not set up in the database yet. Run `pnpm db:push` from the repo root, then restart the API.",
						})
					}
					throw e
				}
				this.logger.log(
					`Hearing host liveness auto-pass userId=${userId} appointmentId=${appointmentId}`
				)
				return {
					redirectUrl: null,
					transactionId,
					workflowId: "commission_hearing_host",
					alreadyVerified: true,
				}
			}

			throw new ORPCError("PRECONDITION_FAILED", {
				message: trimmedGuest
					? "Complete government ID verification first so we can confirm your face, then run the liveness check again."
					: "We couldn't find a face photo from your identity verification. Run identity verification again on your Profile, then try the liveness check.",
			})
		}

		await this.insertPendingSessionLivenessRow({ userId, appointmentId, transactionId, now })

		await this.insertLivenessHypervergeTransaction({
			userId,
			transactionId,
			workflowId,
		})

		const baseAttempt = {
			workflowId,
			transactionId,
			redirectUrl: callbackUrl,
			forceLaunchSDK: "yes" as const,
		}

		let startUrl: string
		try {
			startUrl = await this.launchHostedWorkflow({
				...baseAttempt,
				validateWorkflowInputs: "yes",
				allowEmptyWorkflowInputs: "yes",
				inputs: { inputImage: referenceImage },
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (!identityVerified) {
				throw new ORPCError("PRECONDITION_FAILED", {
					message:
						"Complete identity verification on your Profile first, then run the session liveness check again.",
				})
			}
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: msg || "Failed to start HyperVerge liveness workflow",
			})
		}

		return { redirectUrl: startUrl, transactionId, workflowId, alreadyVerified: false }
	}

	async getSessionLivenessStatus(
		userId: string,
		appointmentId: string,
		guestInviteToken?: string,
		access?: Pick<QlegalSessionContext, "role" | "subOrgIds">
	): Promise<StatusDto> {
		const trimmedGuest = guestInviteToken?.trim()
		await this.assertLobbyLivenessAccess(
			userId,
			appointmentId,
			trimmedGuest,
			access?.role,
			access?.subOrgIds
		)

		if (!trimmedGuest) {
			return this.getDailyLivenessStatus(userId)
		}

		if (await isDevSessionLivenessBypass(userId)) {
			return {
				isVerified: true,
				verifiedAt: new Date().toISOString(),
				transactionId: "DEV_LIVENESS_BYPASS",
				decision: null,
			}
		}

		const [row] = await db
			.select()
			.from(livenessValidations)
			.where(
				and(
					eq(livenessValidations.userId, userId),
					eq(livenessValidations.appointmentId, appointmentId),
					inArray(livenessValidations.status, ["pass", "fail"])
				)
			)
			.orderBy(desc(livenessValidations.createdAt))
			.limit(1)

		const isVerified = row?.status === "pass"
		let rawDecision = row?.decisionJson as LivenessDecisionResult | null | undefined

		// Older rows only stored /v1/output (status only) → misleading "No live face".
		// Re-fetch via apply helper (cooldown + RPM guards) so lobby matches the dashboard.
		if (row?.transactionId && isSparseFailDecision(sanitizeDecision(rawDecision))) {
			try {
				await applyLivenessDecisionFromHypervergeOutput(
					{ liveness: this.hypervergeLiveness },
					row.transactionId
				)
				const [updated] = await db
					.select()
					.from(livenessValidations)
					.where(eq(livenessValidations.id, row.id))
					.limit(1)
				rawDecision = updated?.decisionJson as LivenessDecisionResult | null | undefined
			} catch (e) {
				this.logger.warn(
					`Could not refresh sparse liveness decision for ${row.transactionId}: ${
						e instanceof Error ? e.message : String(e)
					}`
				)
			}
		}

		const decision = sanitizeDecision(rawDecision)

		return {
			isVerified,
			verifiedAt: isVerified ? (row?.createdAt?.toISOString() ?? null) : null,
			transactionId: row?.transactionId ?? null,
			decision,
		}
	}

	async completeSessionLiveness(
		userId: string,
		appointmentId: string,
		transactionId: string,
		guestInviteToken?: string,
		access?: Pick<QlegalSessionContext, "role" | "subOrgIds">
	): Promise<CompleteDto> {
		const trimmedGuest = guestInviteToken?.trim()
		await this.assertLobbyLivenessAccess(
			userId,
			appointmentId,
			trimmedGuest,
			access?.role,
			access?.subOrgIds
		)

		if (!trimmedGuest) {
			return this.completeDailyLiveness(userId, transactionId)
		}

		const tid = transactionId.trim()
		const [existing] = await db
			.select()
			.from(livenessValidations)
			.where(
				and(eq(livenessValidations.userId, userId), eq(livenessValidations.transactionId, tid))
			)
			.limit(1)

		if (!existing) {
			throw new ORPCError("NOT_FOUND", { message: "Unknown liveness transaction" })
		}

		const ready = await this.resolveLivenessCompleteFromDb({
			transactionId: tid,
			row: existing,
			scope: "session",
		})
		if (ready) return ready

		return {
			transactionId: tid,
			status: "PENDING",
			decision: null,
		}
	}
}
