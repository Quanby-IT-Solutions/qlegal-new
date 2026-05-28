import { Injectable, Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"
import { env, publicAppUrl } from "@/config/env.config"
import { buildLmsUpsertInput } from "@/services/lms/build-lms-upsert-input"
import { LmsClient } from "@/services/lms/lms.client"

type StartTrainingDto = V1Outputs["integration"]["startTraining"]
type SyncAccountDto = V1Outputs["integration"]["syncAccount"]
type ProgressDto = V1Outputs["integration"]["progress"]
type CertificateDto = V1Outputs["integration"]["certificate"]
type SimulateDto = V1Outputs["integration"]["simulateCompletion"]

const DEFAULT_CLASS_CODE = "ENP-BATCH-DEFAULT"

function lmsSsoRedirectUri(): string {
	const explicit = env.LMS_INTEGRATION_SSO_REDIRECT_URI?.trim()
	if (explicit) return explicit
	return `${publicAppUrl()}/sso/callback`
}

@Injectable()
export class IntegrationService {
	private readonly log = new Logger(IntegrationService.name)

	constructor(private readonly lms: LmsClient) {}

	/**
	 * Draft flow §1 → §2 → §3: upsert, enroll, mint SSO code, return browser redirect URL.
	 */
	async startTraining(userId: string): Promise<StartTrainingDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow) {
			throw new ORPCError("UNAUTHORIZED", { message: "User not found" })
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP users can start LMS training.",
			})
		}

		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim() ?? DEFAULT_CLASS_CODE
		const redirectUri = lmsSsoRedirectUri()

		const liveBase = env.LMS_INTEGRATION_BASE_URL?.trim()
		if (
			liveBase &&
			env.LMS_INTEGRATION_SSO_HANDOFF_MODE === "hmac" &&
			!env.LMS_INTEGRATION_COURSE_URL?.trim()
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"LMS_INTEGRATION_COURSE_URL must point at QLearn (course or /sso entry) when LMS_INTEGRATION_SSO_HANDOFF_MODE=hmac.",
			})
		}
		if (
			liveBase &&
			env.LMS_INTEGRATION_SSO_HANDOFF_MODE === "hmac" &&
			!env.LMS_INTEGRATION_SHARED_SECRET?.trim()
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"LMS_INTEGRATION_SHARED_SECRET is required when LMS_INTEGRATION_SSO_HANDOFF_MODE=hmac (must match QLearn QLEGAL_SSO_SHARED_SECRET).",
			})
		}

		let upsert
		let enrollment
		let sso
		try {
			upsert = await this.lms.upsertUser(buildLmsUpsertInput(userRow, enp))
			enrollment = await this.lms.enroll({
				id: userId,
				classCode,
				...(env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim()
					? { courseId: env.LMS_INTEGRATION_DEFAULT_COURSE_ID.trim() }
					: {}),
			})
			sso = await this.lms.createSsoCode({
				id: userId,
				email: userRow.email,
				redirectUri,
				classCode,
			})
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`startTraining LMS call failed for user=${userId}: ${msg}`)
			throw new ORPCError("BAD_GATEWAY", {
				message: msg.includes("LMS") ? msg : `Could not reach QLearn: ${msg}`,
			})
		}

		this.log.log(
			`startTraining user=${userId} lms=${upsert.lmsUserId} action=${upsert.action} class=${classCode} alreadyEnrolled=${enrollment.alreadyEnrolled} stub=${this.lms.isStubMode}`
		)

		// Demo login is only for stub mode; live LMS uses upsert + SSO for the signed-in ENP.
		const demoCredentials =
			this.lms.isStubMode &&
			env.LMS_INTEGRATION_DEMO_EMAIL &&
			env.LMS_INTEGRATION_DEMO_PASSWORD
				? {
						email: env.LMS_INTEGRATION_DEMO_EMAIL,
						password: env.LMS_INTEGRATION_DEMO_PASSWORD,
					}
				: null

		return {
			redirectUrl: sso.redirectUrl,
			classCode,
			alreadyEnrolled: enrollment.alreadyEnrolled,
			codeExpiresInSeconds: sso.expiresInSeconds,
			ssoHandoffMode: sso.handoffMode,
			demoCredentials,
		}
	}

	/** Draft §1 + §2 only: register learner in QLearn without minting an SSO code or opening a tab. */
	async syncAccount(userId: string): Promise<SyncAccountDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow) {
			throw new ORPCError("UNAUTHORIZED", { message: "User not found" })
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP users can sync to QLearn.",
			})
		}

		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim() ?? DEFAULT_CLASS_CODE

		let upsert
		let enrollment
		try {
			upsert = await this.lms.upsertUser(buildLmsUpsertInput(userRow, enp))
			enrollment = await this.lms.enroll({
				id: userId,
				classCode,
				...(env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim()
					? { courseId: env.LMS_INTEGRATION_DEFAULT_COURSE_ID.trim() }
					: {}),
			})
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`syncAccount LMS call failed for user=${userId}: ${msg}`)
			throw new ORPCError("BAD_GATEWAY", {
				message: msg.includes("LMS") ? msg : `Could not reach QLearn: ${msg}`,
			})
		}

		this.log.log(
			`syncAccount user=${userId} lms=${upsert.lmsUserId} action=${upsert.action} class=${classCode} alreadyEnrolled=${enrollment.alreadyEnrolled} stub=${this.lms.isStubMode}`
		)

		return {
			success: true as const,
			lmsUserId: upsert.lmsUserId,
			upsertAction: upsert.action,
			classCode,
			alreadyEnrolled: enrollment.alreadyEnrolled,
		}
	}

	async getProgress(userId: string): Promise<ProgressDto> {
		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim()
		if (!classCode) {
			return {
				enrolled: false,
				classCode: null,
				progressPercent: 0,
				completion: "not_started",
				passed: false,
				lastAccessedAt: null,
			}
		}

		const [enp] = await db
			.select({
				certificateStatus: enpProfiles.certificateStatus,
				courseCompletedAt: enpProfiles.courseCompletedAt,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)

		if (enp?.courseCompletedAt || enp?.certificateStatus === "certified") {
			return {
				enrolled: true,
				classCode,
				progressPercent: 100,
				completion: "completed",
				passed: true,
				lastAccessedAt: null,
			}
		}

		try {
			const progress = await this.lms.getProgress({ id: userId, classCode })
			return {
				enrolled: true,
				classCode,
				progressPercent: progress.progressPercent,
				completion: progress.completion,
				passed: progress.passed,
				lastAccessedAt: progress.lastAccessedAt,
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`getProgress failed for user=${userId}: ${msg}`)
			return {
				enrolled: false,
				classCode,
				progressPercent: 0,
				completion: "not_started",
				passed: false,
				lastAccessedAt: null,
			}
		}
	}

	async getCertificate(userId: string): Promise<CertificateDto> {
		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim()
		if (!classCode) {
			return { issued: false }
		}

		const cert = await this.lms.getCertificate({ id: userId, classCode })
		if (
			!cert.issued ||
			!cert.certificateNumber ||
			!cert.issuedAt ||
			!cert.downloadUrl ||
			!cert.verifyUrl
		) {
			return { issued: false }
		}
		return {
			issued: true,
			certificateNumber: cert.certificateNumber,
			issuedAt: cert.issuedAt,
			downloadUrl: cert.downloadUrl,
			verifyUrl: cert.verifyUrl,
		}
	}

	async simulateCompletion(userId: string): Promise<SimulateDto> {
		if (env.NODE_ENV === "production") {
			throw new ORPCError("FORBIDDEN", {
				message: "simulateCompletion is disabled in production.",
			})
		}
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "ENP profile required." })
		}

		const now = new Date()
		const certificateId = enp.certificateId ?? `QL-LMS-${randomUUID().slice(0, 8).toUpperCase()}`

		await db
			.update(enpProfiles)
			.set({
				courseCompletedAt: enp.courseCompletedAt ?? now,
				certificateStatus: "certified",
				certificateId,
				updatedAt: now,
			})
			.where(eq(enpProfiles.userId, userId))

		return { success: true, certificateId }
	}

	/** Used by onboarding: mark course complete when QLearn reports completion. */
	async syncCourseCompletionFromLms(userId: string): Promise<{ completed: boolean }> {
		const progress = await this.getProgress(userId)
		if (progress.completion !== "completed" && !progress.passed) {
			return { completed: false }
		}

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp || enp.courseCompletedAt) {
			return { completed: Boolean(enp?.courseCompletedAt) }
		}

		const now = new Date()
		await db
			.update(enpProfiles)
			.set({ courseCompletedAt: now, updatedAt: now })
			.where(eq(enpProfiles.userId, userId))

		return { completed: true }
	}
}
