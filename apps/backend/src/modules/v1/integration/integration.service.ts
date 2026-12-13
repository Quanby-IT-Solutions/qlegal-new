import {
	BadGatewayException,
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { Readable } from "node:stream"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"
import type { Response } from "express"

import { enpProfiles, fileObjects, users } from "@repo/db/schema"

import { buildLmsUpsertInput } from "@/services/lms/build-lms-upsert-input"
import {
	inferLmsCertificateS3PdfUrl,
	isDirectLmsCertificatePdfUrl,
	isLmsTrainingComplete,
	isQlearnCertificateNumber,
	LmsClient,
	normalizeQlearnCertificateNumber,
	resolveLmsCertificatePdfUrls,
	resolveQlearnStudentCertificateViewUrl,
} from "@/services/lms/lms.client"
import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"
import { env, publicAppUrl } from "@/config/env.config"
import { createFileStorageAdapter } from "@/modules/v1/files/file-storage.adapter"

type StartTrainingDto = V1Outputs["integration"]["startTraining"]
type SyncAccountDto = V1Outputs["integration"]["syncAccount"]
type ProgressDto = V1Outputs["integration"]["progress"]
type CertificateDto = V1Outputs["integration"]["certificate"]
type SimulateDto = V1Outputs["integration"]["simulateCompletion"]

const DEFAULT_CLASS_CODE = "ENP-BATCH-DEFAULT"

function isLmsIntegrationConfigured(): boolean {
	return Boolean(env.LMS_INTEGRATION_BASE_URL?.trim())
}

/** True when a stored id was invented locally — not issued by QLearn. */
function isLocallyGeneratedCertificateId(certificateId: string | null | undefined): boolean {
	if (!certificateId?.trim()) return false
	const id = certificateId.trim().toUpperCase()
	return id.startsWith("QL-ENP-") || id.startsWith("QL-LMS-")
}

/** QLearn create-code body: where the learner lands on QLearn after SSO (course view). */
function lmsCreateCodeRedirectUri(): string {
	const explicit = env.LMS_INTEGRATION_SSO_REDIRECT_URI?.trim()
	if (explicit) return explicit
	const course = env.LMS_INTEGRATION_COURSE_URL?.trim()
	if (course) return course
	throw new ORPCError("BAD_REQUEST", {
		message:
			"Set LMS_INTEGRATION_COURSE_URL or LMS_INTEGRATION_SSO_REDIRECT_URI (QLearn course URL for create-code redirectUri).",
	})
}

/** QLegal page after the learner returns from QLearn (fallback redeem URL `returnTo` only). */
function lmsQlegalReturnUri(): string {
	const explicit = env.LMS_INTEGRATION_QLEGAL_RETURN_URI?.trim()
	if (explicit) return explicit
	return `${publicAppUrl()}/sso/callback`
}

/** Browser-facing download route (proxies QLearn integration API with server credentials). */
function qlegalLmsCertificateDownloadUrl(asAttachment = true): string {
	const base = `${publicAppUrl()}/api/v1/integration/lms/training/certificate/download`
	return asAttachment ? `${base}?download=1` : base
}

function assertPdfBuffer(buffer: Buffer): void {
	const scanLimit = Math.min(buffer.length, 1024)
	const prefix = buffer.subarray(0, scanLimit).toString("latin1")
	if (!prefix.includes("%PDF-")) {
		throw new BadGatewayException(
			"QLearn did not return a valid certificate PDF yet. Try Refresh in a few minutes."
		)
	}
}

function formatLmsCertificateDownloadError(raw: string): string {
	if (raw.includes("qlearn-cert.png") || (raw.includes("ENOENT") && raw.includes("certificate"))) {
		return (
			"QLearn could not generate the certificate PDF (QLearn server is missing its certificate template). " +
			"View or download your certificate on QLearn at qlearns.com → Student → Certificates."
		)
	}
	return raw.length > 320 ? `${raw.slice(0, 320)}…` : raw
}

@Injectable()
export class IntegrationService {
	private readonly log = new Logger(IntegrationService.name)

	constructor(private readonly lms: LmsClient) {}

	/** Persist QLearn `certificateNumber` on the ENP profile (never a locally invented id). */
	private async reconcileQlearnCertificateId(
		userId: string,
		certificateNumber: string
	): Promise<void> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) return
		const now = new Date()
		if (
			enp.certificateId === certificateNumber &&
			enp.certificateStatus === "certified" &&
			enp.courseCompletedAt &&
			!isLocallyGeneratedCertificateId(enp.certificateId)
		) {
			return
		}
		await db
			.update(enpProfiles)
			.set({
				certificateId: certificateNumber,
				certificateStatus: "certified",
				courseCompletedAt: enp.courseCompletedAt ?? now,
				updatedAt: now,
			})
			.where(eq(enpProfiles.userId, userId))
	}

	/** When QLearn certificates/query is empty or flaky, use the reconciled ENP profile id. */
	private async certificateFromEnpProfile(
		userId: string
	): Promise<Awaited<ReturnType<LmsClient["getCertificate"]>> | null> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const raw = enp?.certificateId
		if (!raw || isLocallyGeneratedCertificateId(raw) || !isQlearnCertificateNumber(raw)) {
			return null
		}
		const certificateNumber = normalizeQlearnCertificateNumber(raw)
		const pdfUrl = inferLmsCertificateS3PdfUrl(certificateNumber)
		return {
			issued: true,
			certificateNumber,
			issuedAt: enp?.courseCompletedAt?.toISOString() ?? new Date().toISOString(),
			pdfUrl,
			downloadUrl: pdfUrl,
		}
	}

	private async resolveLmsCertificateForUser(
		userId: string,
		classCode: string
	): Promise<Awaited<ReturnType<LmsClient["getCertificate"]>>> {
		let cert: Awaited<ReturnType<LmsClient["getCertificate"]>> = { issued: false }
		try {
			cert = await this.lms.getCertificate({ id: userId, classCode })
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`resolveLmsCertificateForUser QLearn query failed user=${userId}: ${msg}`)
		}

		if (cert.issued && cert.certificateNumber?.trim()) {
			return {
				...cert,
				certificateNumber: normalizeQlearnCertificateNumber(cert.certificateNumber),
			}
		}

		const profileCert = await this.certificateFromEnpProfile(userId)
		if (profileCert) {
			this.log.warn(
				`resolveLmsCertificateForUser user=${userId} using ENP profile certificate ${profileCert.certificateNumber}`
			)
			return profileCert
		}

		return { issued: false }
	}

	/** Absolute http(s) only — omit relative/junk so oRPC output validation cannot 500 the metadata route. */
	private absoluteHttpUrl(value: string | null | undefined): string | undefined {
		const raw = value?.trim()
		if (!raw) return undefined
		try {
			const parsed = new URL(raw)
			if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined
			return parsed.toString()
		} catch {
			try {
				const resolved = new URL(raw, "https://qlearns.com")
				if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return undefined
				return resolved.toString()
			} catch {
				return undefined
			}
		}
	}

	private toCertificateDto(cert: Awaited<ReturnType<LmsClient["getCertificate"]>>): CertificateDto {
		if (!cert.issued || !cert.certificateNumber) {
			return { issued: false }
		}
		const s3Urls = resolveLmsCertificatePdfUrls(cert)
		const directPdfUrl = s3Urls[0]
		const fromQlearnApi =
			isDirectLmsCertificatePdfUrl(cert.pdfUrl) || isDirectLmsCertificatePdfUrl(cert.downloadUrl)
		if (!fromQlearnApi) {
			this.log.warn(
				`getCertificate cert=${cert.certificateNumber} — QLearn certificates/query ` +
					`omitted S3 pdfUrl/downloadUrl${directPdfUrl ? `; trying inferred ${directPdfUrl}` : ""}`
			)
		}
		const downloadUrl = this.absoluteHttpUrl(directPdfUrl) ?? qlegalLmsCertificateDownloadUrl(true)
		const publicVerifyUrl = this.absoluteHttpUrl(cert.verifyUrl)
		return {
			issued: true,
			certificateNumber: normalizeQlearnCertificateNumber(cert.certificateNumber),
			issuedAt: cert.issuedAt?.trim() || new Date().toISOString(),
			downloadUrl,
			verifyUrl: resolveQlearnStudentCertificateViewUrl(cert.studentViewUrl),
			...(publicVerifyUrl ? { publicVerifyUrl } : {}),
		}
	}

	private shouldCallEnrollment(): boolean {
		return env.LMS_INTEGRATION_ENROLLMENT_MODE !== "skip"
	}

	/**
	 * QLearn flow: upsert → create-code SSO → browser `redirectUrl` (enroll optional via env).
	 */
	async startTraining(userId: string): Promise<StartTrainingDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow) {
			throw new ORPCError("UNAUTHORIZED", { message: "User not found" })
		}

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP users can start LMS training.",
			})
		}

		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim() ?? DEFAULT_CLASS_CODE
		const redirectUri = lmsCreateCodeRedirectUri()
		const qlegalReturnUri = lmsQlegalReturnUri()
		const courseId = env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim() || undefined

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
			const enrollmentMode = this.shouldCallEnrollment() ? "required" : "skip"
			this.log.log(
				`[lms-flow] startTraining user=${userId} enrollmentMode=${enrollmentMode} handoff=${env.LMS_INTEGRATION_SSO_HANDOFF_MODE} class=${classCode} redirectUri=${redirectUri}`
			)
			upsert = await this.lms.upsertUser(buildLmsUpsertInput(userRow, enp))
			if (this.shouldCallEnrollment()) {
				enrollment = await this.lms.enroll({
					id: userId,
					classCode,
					...(env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim()
						? { courseId: env.LMS_INTEGRATION_DEFAULT_COURSE_ID.trim() }
						: {}),
				})
			} else {
				enrollment = {
					classId: `skip_${classCode}`,
					courseId: env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim() ?? "",
					alreadyEnrolled: true,
				}
				this.log.log(
					`[lms-flow] startTraining enroll skipped (QLearn flow: upsert + SSO only) user=${userId} class=${classCode}`
				)
			}
			sso = await this.lms.createSsoCode({
				id: userId,
				email: userRow.email,
				redirectUri,
				qlegalReturnUri,
				classCode,
				courseId,
			})
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`startTraining LMS call failed for user=${userId}: ${msg}`)
			throw new ORPCError("BAD_GATEWAY", {
				message: msg.includes("LMS") ? msg : `Could not reach QLearn: ${msg}`,
			})
		}

		try {
			const handoff = new URL(sso.redirectUrl)
			this.log.log(
				`startTraining user=${userId} lms=${upsert.lmsUserId} action=${upsert.action} class=${classCode} alreadyEnrolled=${enrollment.alreadyEnrolled} handoffPath=${handoff.pathname} handoffHasCode=${handoff.searchParams.has("code")} mode=${sso.handoffMode}`
			)
		} catch {
			this.log.log(
				`startTraining user=${userId} lms=${upsert.lmsUserId} action=${upsert.action} class=${classCode} alreadyEnrolled=${enrollment.alreadyEnrolled} stub=${this.lms.isStubMode}`
			)
		}

		// Demo login is only for stub mode; live LMS uses upsert + SSO for the signed-in ENP.
		const demoCredentials =
			this.lms.isStubMode && env.LMS_INTEGRATION_DEMO_EMAIL && env.LMS_INTEGRATION_DEMO_PASSWORD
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

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only ENP users can sync to QLearn.",
			})
		}

		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim() ?? DEFAULT_CLASS_CODE

		let upsert
		let enrollment
		try {
			const enrollmentMode = this.shouldCallEnrollment() ? "required" : "skip"
			this.log.log(
				`[lms-flow] syncAccount user=${userId} enrollmentMode=${enrollmentMode} class=${classCode}`
			)
			upsert = await this.lms.upsertUser(buildLmsUpsertInput(userRow, enp))
			if (this.shouldCallEnrollment()) {
				enrollment = await this.lms.enroll({
					id: userId,
					classCode,
					...(env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim()
						? { courseId: env.LMS_INTEGRATION_DEFAULT_COURSE_ID.trim() }
						: {}),
				})
			} else {
				enrollment = {
					classId: `skip_${classCode}`,
					courseId: env.LMS_INTEGRATION_DEFAULT_COURSE_ID?.trim() ?? "",
					alreadyEnrolled: true,
				}
				this.log.log(
					`[lms-flow] syncAccount enroll skipped (QLearn flow: upsert only) user=${userId} class=${classCode}`
				)
			}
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
			let cert: Awaited<ReturnType<LmsClient["getCertificate"]>> | null = null
			try {
				cert = await this.lms.getCertificate({ id: userId, classCode })
			} catch {
				// certificate optional for progress display
			}
			if (isLmsTrainingComplete(progress, cert)) {
				return {
					enrolled: true,
					classCode,
					progressPercent: Math.max(progress.progressPercent, 100),
					completion: "completed",
					passed: true,
					lastAccessedAt: progress.lastAccessedAt,
				}
			}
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

		const cert = await this.resolveLmsCertificateForUser(userId, classCode)
		if (!cert.issued || !cert.certificateNumber) {
			return { issued: false }
		}
		if (isLmsIntegrationConfigured()) {
			await this.reconcileQlearnCertificateId(userId, cert.certificateNumber)
		}
		return this.toCertificateDto(cert)
	}

	/**
	 * Ops / legacy path: stream `enp_profiles.certificate_file_object_id` when QLearn has no PDF.
	 */
	private async streamStoredCertificateFile(
		userId: string
	): Promise<{ buffer: Buffer; contentType: string; filename: string } | null> {
		const [enp] = await db
			.select({
				certificateFileObjectId: enpProfiles.certificateFileObjectId,
				certificateId: enpProfiles.certificateId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const fileId = enp?.certificateFileObjectId?.trim()
		if (!fileId) return null

		const [row] = await db
			.select({
				bucket: fileObjects.bucket,
				s3Key: fileObjects.s3Key,
				mime: fileObjects.mime,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!row) {
			this.log.warn(
				`streamCertificateDownload stored file missing user=${userId} fileId=${fileId}`
			)
			return null
		}

		const storage = createFileStorageAdapter(env)
		const opened = await storage.openReadStream(row.bucket, row.s3Key)
		const chunks: Buffer[] = []
		for await (const chunk of opened.stream as Readable) {
			chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
		}
		const buffer = Buffer.concat(chunks)
		assertPdfBuffer(buffer)
		const idTail = (enp?.certificateId?.trim() || userId).replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 48)
		return {
			buffer,
			contentType: opened.contentType || row.mime || "application/pdf",
			filename: `qlegal-certificate-${idTail}.pdf`,
		}
	}

	/** Stream QLearn certificate PDF through qLegal (session auth → integration API key). */
	async streamCertificateDownload(
		userId: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim()
		const sendPdf = (file: { buffer: Buffer; contentType: string }, filename: string) => {
			res.setHeader("Content-Type", file.contentType || "application/pdf")
			res.setHeader(
				"Content-Disposition",
				opts?.download ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`
			)
			res.setHeader("Cache-Control", "private, max-age=300")
			res.status(200).send(file.buffer)
		}

		if (!classCode) {
			const stored = await this.streamStoredCertificateFile(userId)
			if (stored) {
				sendPdf(stored, stored.filename)
				return
			}
			throw new BadRequestException("LMS integration class code is not configured.")
		}

		const cert = await this.resolveLmsCertificateForUser(userId, classCode)
		if (!cert.issued || !cert.certificateNumber) {
			const stored = await this.streamStoredCertificateFile(userId)
			if (stored) {
				this.log.log(
					`streamCertificateDownload serving stored certificate file user=${userId} (QLearn not issued)`
				)
				sendPdf(stored, stored.filename)
				return
			}
			throw new NotFoundException("QLearn certificate is not issued yet.")
		}

		let file: { buffer: Buffer; contentType: string } | undefined
		const s3Urls = resolveLmsCertificatePdfUrls(cert)

		for (const pdfUrl of s3Urls) {
			try {
				this.log.debug(
					`streamCertificateDownload fetching direct pdfUrl user=${userId} cert=${cert.certificateNumber} url=${pdfUrl}`
				)
				file = await this.lms.downloadCertificateFromUrl(pdfUrl)
				break
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err)
				this.log.warn(
					`streamCertificateDownload direct pdfUrl failed user=${userId} cert=${cert.certificateNumber}: ${msg}`
				)
			}
		}

		if (!file) {
			try {
				file = await this.lms.downloadCertificateFile({
					certificateNumber: cert.certificateNumber,
					classCode,
				})
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err)
				this.log.warn(
					`streamCertificateDownload integration download failed user=${userId} cert=${cert.certificateNumber}: ${msg}`
				)
				const stored = await this.streamStoredCertificateFile(userId)
				if (stored) {
					this.log.log(
						`streamCertificateDownload serving stored certificate file user=${userId} (QLearn download failed)`
					)
					sendPdf(stored, stored.filename)
					return
				}
				throw new BadGatewayException(
					`Could not download QLearn certificate PDF. ${formatLmsCertificateDownloadError(msg)}`
				)
			}
		}

		assertPdfBuffer(file.buffer)

		const filename = `qlearn-certificate-${cert.certificateNumber}.pdf`
		sendPdf(file, filename)
	}

	async simulateCompletion(userId: string): Promise<SimulateDto> {
		if (env.NODE_ENV === "production") {
			throw new ORPCError("FORBIDDEN", {
				message: "simulateCompletion is disabled in production.",
			})
		}
		if (isLmsIntegrationConfigured()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"simulateCompletion is disabled when QLearn LMS integration is active. Complete the course on QLearn and sync progress.",
			})
		}
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "ENP profile required." })
		}

		const now = new Date()
		const certificateId =
			enp.certificateId ?? `QL-LMS-DEV-${randomUUID().slice(0, 8).toUpperCase()}`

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

	/** Used by onboarding: mark course + QLearn Final Quiz complete when progress reports passed/completed. */
	async syncCourseCompletionFromLms(userId: string): Promise<{ completed: boolean }> {
		const classCode = env.LMS_INTEGRATION_DEFAULT_CLASS_CODE?.trim()
		const lmsConfigured = isLmsIntegrationConfigured() && Boolean(classCode)

		let progressForCheck: Parameters<typeof isLmsTrainingComplete>[0]
		let certificate: Awaited<ReturnType<LmsClient["getCertificate"]>> | null = null

		if (lmsConfigured && classCode) {
			// Always read live QLearn state — do not trust local courseCompletedAt/certificateStatus.
			progressForCheck = await this.lms.getProgress({ id: userId, classCode })
			try {
				certificate = await this.resolveLmsCertificateForUser(userId, classCode)
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err)
				this.log.warn(`syncCourseCompletion certificate lookup failed user=${userId}: ${msg}`)
			}
		} else {
			const progress = await this.getProgress(userId)
			progressForCheck = {
				progressPercent: progress.progressPercent,
				completion: progress.completion,
				passed: progress.passed,
				lastAccessedAt: progress.lastAccessedAt,
			}
			if (classCode) {
				try {
					certificate = await this.resolveLmsCertificateForUser(userId, classCode)
				} catch (err) {
					const msg = err instanceof Error ? err.message : String(err)
					this.log.warn(`syncCourseCompletion certificate lookup failed user=${userId}: ${msg}`)
				}
			}
		}

		if (!isLmsTrainingComplete(progressForCheck, certificate)) {
			this.log.warn(
				`syncCourseCompletion not ready user=${userId} progressPercent=${progressForCheck.progressPercent} completion=${progressForCheck.completion} passed=${progressForCheck.passed} certIssued=${certificate?.issued ?? false}`
			)
			return { completed: false }
		}

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			return { completed: false }
		}

		const now = new Date()
		const certNumber =
			certificate?.issued && certificate.certificateNumber?.trim()
				? certificate.certificateNumber.trim()
				: null

		if (!enp.courseCompletedAt) {
			await db
				.update(enpProfiles)
				.set({ courseCompletedAt: now, updatedAt: now })
				.where(eq(enpProfiles.userId, userId))
		}

		if (certNumber) {
			await this.reconcileQlearnCertificateId(userId, certNumber)
		} else if (!lmsConfigured) {
			await db
				.update(enpProfiles)
				.set({
					courseCompletedAt: enp.courseCompletedAt ?? now,
					certificateStatus: "certified",
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, userId))
		} else {
			this.log.warn(
				`syncCourseCompletion course marked complete user=${userId} but QLearn certificate not issued yet`
			)
		}

		return { completed: true }
	}
}
