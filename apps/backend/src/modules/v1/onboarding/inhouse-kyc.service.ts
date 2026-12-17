import {
	BadRequestException,
	HttpException,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"
import type { Express } from "express"

import { auditEvents, clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import {
	normalizeQkycIdTypeHint,
	QKYC_ID_TYPES,
	QkycBadImageError,
	qkycIdTypeLabel,
	qkycPrecheck,
	type QkycPrecheckKind,
	type QkycPrecheckResponse,
	qkycVerify,
	type QkycVerifyResponse,
} from "@/services/qkyc/qkyc.client"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { EventsService } from "@/modules/v1/events/events.service"
import { discardTempUpload, FilesService } from "@/modules/v1/files/files.service"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import {
	persistDisplayedKycIdentity,
	resolveDisplayedKycTarget,
} from "./lib/displayed-kyc-identity"
import { INHOUSE_KYC_PROVIDER, INHOUSE_KYC_TXN_PREFIX } from "./lib/inhouse-kyc-txn"
import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./lib/resolve-hyperverge-identity-profile-update"
import { OnboardingService } from "./onboarding.service"

/** Reasons shown to the user: drop raw model scores such as "(score 0.24)". The full reasons stay stored on the KYC record. */
/** Plain-language text for each engine reason. Users never see internal field names, scores or flags. */
function userFacingReason(reason: string): string {
	const r = reason.toLowerCase()
	if (r.startsWith("could not read required field") || r.startsWith("low ocr confidence") || r.includes("not recognised from ocr"))
		return "We could not read all the details on your ID. Please try again with a clear, well-lit photo of the ID."
	if (r.includes("borderline face match") || r.includes("face match uncertain") || r.includes("face uncertain"))
		return "We could not confirm the face match automatically, so your verification is being checked by our team."
	if (r.includes("face does not match")) return "The selfie did not match the photo on the ID."
	if (r.includes("face on id image not clear")) return "The photo on your ID was not clear enough."
	if (r.includes("no face found in selfie")) return "We could not find a face in the selfie."
	if (r.startsWith("id expired on")) return "This ID has expired."
	if (r.includes("not yet validated on real samples")) return "This ID type needs a manual check by our team."
	if (r.includes("quality")) return "The photo quality was not good enough for an automatic check."
	if (r.includes("back of the card")) return "The ID photo looks like the back of the card."
	if (r.includes("does not look like an accepted id") || r.includes("not accepted"))
		return "This ID isn't accepted. Please use a Philippine ID from the list or your passport."
	if (r.includes("screen") || r.includes("photocopy") || r.includes("copy") || r.includes("edit"))
		return "The ID photo needs a manual check by our team."
	// Fallback: drop scores and anything that looks like an internal identifier (snake_case names).
	const cleaned = reason
		.replace(/\s*\((?:score|similarity)[^)]*\)/gi, "")
		.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, "")
		.replace(/\s{2,}/g, " ")
		.replace(/:\s*$/, "")
		.trim()
	return cleaned || "Your verification is being checked by our team."
}

export type InhouseKycConfig = {
	provider: "hyperverge" | "inhouse"
	idTypes: { key: string; label: string; back: boolean }[]
	/** Stage 2: capture quality pre-check and "Continue on your phone" are available. */
	precheck: boolean
	phoneHandoff: boolean
}

export type InhouseKycResult = {
	transactionId: string
	decision: "approved" | "declined" | "review" | "retake"
	/** HyperVerge-style status the web already understands. "retake": the ID photo was unreadable; nothing changed on the profile. */
	status: "approved" | "declined" | "needs_review" | "retake"
	identityStatus: "unverified" | "pending" | "verified" | "failed" | "preserved"
	reasons: string[]
	reasonCode: string | null
	nextAction: string | null
	retryAllowed: boolean
	userMessage: string | null
	idType: string | null
	expiryDate: string | null
}

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"])
const RATE_WINDOW_MS = 10 * 60_000
const RATE_MAX = 10
/** Same event name as HypervergeWebhookService.IDENTITY_UPDATED_EVENT. */
const IDENTITY_UPDATED_EVENT = "identity:updated"

function sniffImageMime(head: Buffer): string | null {
	if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)
		return "image/jpeg"
	if (
		head.length >= 8 &&
		head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
	)
		return "image/png"
	if (
		head.length >= 12 &&
		head.subarray(0, 4).toString("ascii") === "RIFF" &&
		head.subarray(8, 12).toString("ascii") === "WEBP"
	)
		return "image/webp"
	return null
}

function isoDateOrNull(value: unknown): string | null {
	return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? value.trim() : null
}

function str(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

export type KycFiles = {
	idImage?: Express.Multer.File
	selfie?: Express.Multer.File
	idBack?: Express.Multer.File
}

const PRECHECK_MAX = 60

function rec(v: unknown): Record<string, unknown> | null {
	return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function summarizeTamper(v: unknown) {
	const t = rec(v)
	if (!t) return null
	return {
		flagged: Array.isArray(t.flagged) ? t.flagged : [],
		infoOnly: Array.isArray(t.info_only) ? t.info_only : [],
	}
}

function summarizeBack(v: unknown) {
	const b = rec(v)
	if (!b) return null
	return {
		provided: b.provided === true,
		qrFound: typeof b.qr_found === "boolean" ? b.qr_found : null,
		barcodeFound: typeof b.barcode_found === "boolean" ? b.barcode_found : null,
		textLines: typeof b.n_lines === "number" ? b.n_lines : null,
	}
}

function summarizeClassifier(v: unknown) {
	const c = rec(v)
	if (!c || typeof c.label !== "string") return null
	return { label: c.label, prob: typeof c.prob === "number" ? c.prob : null, used: c.used === true }
}

/**
 * Quanby in-house eKYC (qkyc). Used instead of the HyperVerge SDK when KYC_PROVIDER=inhouse.
 * Writes the decision to the same places a HyperVerge result lands: a `hyperverge_transactions` row
 * (provider "inhouse", transaction id `qkyc-…`), the displayed ENP/client profile identity fields,
 * and an audit event. HyperVerge stays the default when the flag is unset.
 */
@Injectable()
export class InhouseKycService {
	private readonly log = new Logger(InhouseKycService.name)
	private readonly attempts = new Map<string, number[]>()
	private readonly prechecks = new Map<string, number[]>()

	constructor(
		private readonly onboarding: OnboardingService,
		private readonly files: FilesService,
		private readonly events: EventsService
	) {}

	isEnabled(): boolean {
		return env.KYC_PROVIDER === INHOUSE_KYC_PROVIDER
	}

	getConfig(): InhouseKycConfig {
		return {
			provider: this.isEnabled() ? "inhouse" : "hyperverge",
			idTypes: this.isEnabled()
				? QKYC_ID_TYPES.map(t => ({ key: t.key, label: t.label, back: t.back }))
				: [],
			precheck: this.isEnabled(),
			phoneHandoff: this.isEnabled(),
		}
	}

	private assertRate(userId: string): void {
		const now = Date.now()
		const recent = (this.attempts.get(userId) ?? []).filter(t => now - t < RATE_WINDOW_MS)
		if (recent.length >= RATE_MAX) {
			throw new HttpException("Too many verification attempts. Please wait a few minutes.", 429)
		}
		recent.push(now)
		this.attempts.set(userId, recent)
	}

	async verify(
		userId: string,
		files: KycFiles,
		idTypeHintRaw?: unknown,
		via: "web" | "phone" = "web"
	): Promise<InhouseKycResult> {
		try {
			return await this.verifyInner(userId, files, idTypeHintRaw, via)
		} finally {
			await discardTempUpload(files.idImage)
			await discardTempUpload(files.selfie)
			await discardTempUpload(files.idBack)
		}
	}

	/** Stage 2 quality gate for one captured image (blur, glare, size, face, framing). Nothing is stored. */
	async precheck(
		userId: string,
		file: Express.Multer.File | undefined,
		kindRaw: unknown
	): Promise<QkycPrecheckResponse> {
		try {
			if (!this.isEnabled())
				throw new NotFoundException("In-house identity verification is not enabled.")
			const kind: QkycPrecheckKind =
				kindRaw === "id_back" || kindRaw === "selfie" ? kindRaw : "id_front"
			const now = Date.now()
			const recent = (this.prechecks.get(userId) ?? []).filter(t => now - t < RATE_WINDOW_MS)
			if (recent.length >= PRECHECK_MAX) {
				throw new HttpException("Too many photo checks. Please wait a few minutes.", 429)
			}
			recent.push(now)
			this.prechecks.set(userId, recent)
			const what = kind === "selfie" ? "face" : kind === "id_back" ? "ID back" : "ID"
			const image = await this.readImage(file, what)
			try {
				return await qkycPrecheck({ ...image, filename: "precheck.jpg" }, kind)
			} catch (error) {
				if (error instanceof QkycBadImageError) throw new BadRequestException(error.message)
				// Never block the user because the pre-check is down: let them continue to submit.
				this.log.warn("QKYC_PRECHECK_FAILED " + (error instanceof Error ? error.message : String(error)))
				return {
					kind,
					ok: true,
					retake: false,
					issues: [],
					warnings: [],
					messages: [],
					suggest_phone: false,
				}
			}
		} finally {
			await discardTempUpload(file)
		}
	}

	private async readImage(file: Express.Multer.File | undefined, what: string) {
		if (!file?.path) throw new BadRequestException(`Add a photo of your ${what}.`)
		const buffer = await readFile(file.path)
		if (buffer.length === 0) throw new BadRequestException(`The ${what} photo is empty.`)
		const mime = sniffImageMime(buffer.subarray(0, 16))
		if (!mime || !IMAGE_MIMES.has(mime)) {
			throw new BadRequestException(`The ${what} photo must be a JPEG, PNG or WebP image.`)
		}
		return { buffer, mime }
	}

	private async verifyInner(
		userId: string,
		files: KycFiles,
		idTypeHintRaw: unknown,
		via: "web" | "phone"
	): Promise<InhouseKycResult> {
		if (!this.isEnabled())
			throw new NotFoundException("In-house identity verification is not enabled.")
		if (!env.QKYC_URL || !env.QKYC_API_KEY?.trim()) {
			throw new ServiceUnavailableException("In-house identity verification is not configured.")
		}
		this.assertRate(userId)

		try {
			await this.onboarding.assertCanStartIdentityKyc(userId)
		} catch (error) {
			if (error instanceof ORPCError) throw new HttpException(error.message, error.status)
			throw error
		}

		const idImage = await this.readImage(files.idImage, "ID")
		const selfie = await this.readImage(files.selfie, "face")
		const idBack = files.idBack?.path ? await this.readImage(files.idBack, "ID back") : null
		const idTypeHint = normalizeQkycIdTypeHint(idTypeHintRaw)

		const createdAt = new Date()
		const reference = `${INHOUSE_KYC_TXN_PREFIX}${randomUUID()}`
		const baseRaw = {
			workflowKind: "onboarding",
			provider: INHOUSE_KYC_PROVIDER,
			idTypeHint: idTypeHint ?? null,
			capturedVia: via,
			idBackProvided: !!idBack,
		}
		const [txn] = await db
			.insert(hypervergeTransactions)
			.values({
				userId,
				hvTransactionId: reference,
				status: "started",
				rawResponseJson: baseRaw,
				createdAt,
				updatedAt: createdAt,
			})
			.returning({ id: hypervergeTransactions.id })
		if (!txn) throw new Error("Could not record the KYC attempt")

		let result: QkycVerifyResponse
		try {
			result = await qkycVerify({
				idImage: { ...idImage, filename: "id.jpg" },
				selfie: { ...selfie, filename: "selfie.jpg" },
				reference,
				idTypeHint,
				idBack: idBack ? { ...idBack, filename: "id-back.jpg" } : null,
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			const badImage = error instanceof QkycBadImageError
			this.log.warn(
				`QKYC_VERIFY_FAILED transactionId=${reference} badImage=${badImage}: ${message}`
			)
			const failedAt = new Date()
			await db
				.update(hypervergeTransactions)
				.set({
					status: "fail",
					rawResponseJson: {
						...baseRaw,
						qkycError: message.slice(0, 300),
						qkycErrorAt: failedAt.toISOString(),
					},
					updatedAt: failedAt,
				})
				.where(eq(hypervergeTransactions.id, txn.id))
			if (badImage) throw new BadRequestException(message)
			throw new ServiceUnavailableException(
				"The identity check service is unavailable right now. Please try again in a few minutes."
			)
		}

		// Keep the captured images with the KYC record (same bucket/purpose as manual ID images).
		let idImageFileId: string | null = null
		let selfieFileId: string | null = null
		let idBackFileId: string | null = null
		try {
			if (files.idImage) {
				idImageFileId = (
					await this.files.adminUploadManualIdImage({ targetUserId: userId, file: files.idImage })
				).fileObjectId
			}
			if (files.idBack?.path && idBack) {
				idBackFileId = (
					await this.files.adminUploadManualIdImage({ targetUserId: userId, file: files.idBack })
				).fileObjectId
			}
			if (files.selfie) {
				selfieFileId = (
					await this.files.adminUploadManualIdImage({ targetUserId: userId, file: files.selfie })
				).fileObjectId
			}
		} catch (error) {
			this.log.warn(
				`QKYC_IMAGE_STORE_FAILED transactionId=${reference}: ${error instanceof Error ? error.message : String(error)}`
			)
		}

		// Unreadable capture (e.g. out of focus): qkyc could not recognise the ID type at all. Ask for a retake
		// right away instead of parking the user in "pending review".
		const unreadable = result.decision === "review" && !str(result.ocr?.id_type)
		// A recognised document that is not accepted (unlisted, or a foreign ID that is not a passport):
		// the user is asked for a different ID; the profile is left unchanged, like a retake.
		const notAccepted = result.decision === "declined" && result.reason_code === "id_not_accepted"
		const hvStatus = unreadable
			? ("retake" as const)
			: result.decision === "approved"
				? ("approved" as const)
				: result.decision === "review"
					? ("needs_review" as const)
					: ("declined" as const)
		const dbStatus = mapHypervergeStatusToDbStatus(hvStatus)
		const fields = (result.ocr?.fields ?? {}) as Record<string, unknown>
		const idTypeKey = str(result.ocr?.id_type) ?? idTypeHint ?? null
		const idTypeLabel = qkycIdTypeLabel(idTypeKey)
		const expiryDate =
			isoDateOrNull(result.expiry_date) ??
			isoDateOrNull(result.sc_list?.["expiry_date"]) ??
			isoDateOrNull(fields["expiry_date"])
		const now = new Date()

		const mergedFields: Record<string, string> = {}
		if (idTypeLabel) {
			mergedFields.documentType = idTypeLabel
			mergedFields.idType = idTypeLabel
		}
		const idNumber =
			str(fields["id_number"]) ??
			str(fields["license_number"]) ??
			str(fields["passport_number"]) ??
			str(fields["crn"])
		if (idNumber) mergedFields.idNumber = idNumber
		const fullName =
			str(fields["name"]) ??
			([
				str(fields["given_names"]) ?? str(fields["given_name"]),
				str(fields["middle_name"]),
				str(fields["last_name"]) ?? str(fields["surname"]),
			]
				.filter(Boolean)
				.join(" ") ||
				null)
		if (fullName) mergedFields.fullName = fullName
		const birth = isoDateOrNull(fields["birth_date"])
		if (birth) mergedFields.dateOfBirth = birth
		if (expiryDate) mergedFields.expiryDate = expiryDate

		const qkycSummary = {
			decisionId: result.decision_id ?? null,
			decision: result.decision,
			reasons: result.reasons ?? [],
			reasonCode: result.reason_code ?? null,
			nextAction: result.next_action ?? null,
			retryAllowed: result.retry_allowed === true,
			idType: idTypeKey,
			mrzValid: result.ocr?.mrz_valid ?? null,
			ocrTuned: result.ocr?.tuned ?? null,
			scList: result.sc_list ?? null,
			faceMatch: result.face_match ?? null,
			liveness: result.liveness ?? null,
			expiryDate,
			// stage 2 signals (no personal data): capture quality, recapture/copy/tamper, back side, classifier
			flags: Array.isArray(result["flags_list"]) ? (result["flags_list"] as string[]) : [],
			quality: (result["quality"] as Record<string, unknown> | undefined) ?? null,
			tamper: summarizeTamper(result["tamper"]),
			back: summarizeBack(result["back"]),
			classifier: summarizeClassifier(result["classifier"]),
		}

		let identityStatus: InhouseKycResult["identityStatus"] = "preserved"
		await db.transaction(async tx => {
			await tx
				.update(hypervergeTransactions)
				.set({
					status: dbStatus,
					rawResponseJson: { ...baseRaw, applicationStatus: hvStatus, qkyc: qkycSummary },
					ocrJson: {
						capturedAt: now.toISOString(),
						hvTransactionId: reference,
						source: INHOUSE_KYC_PROVIDER,
						modules: [],
						mergedFields,
						userDetails: null,
					},
					idImageFileId,
					selfieFileId,
					idImageBackFileId: idBackFileId,
					kycArtifactsSyncedAt: now,
					webhookReceivedAt: now,
					sdkCallbackAt: now,
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, txn.id))

			const [enpRow] = await tx
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, userId))
				.limit(1)
			const [clientRow] = await tx
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
			const target =
				unreadable || notAccepted
					? null
				: await resolveDisplayedKycTarget(userId, enpRow, clientRow, tx)
			if (!target) return
			const profileRow = target.row
			const update = resolveHypervergeIdentityProfileUpdate(hvStatus, profileRow, {
				workflowKind: "onboarding",
				webhookReceivedAt: null,
				sdkCallbackAt: null,
				now,
				successPendingDedupe: false,
				txnCreatedAt: createdAt,
			})
			if (update.apply) {
				identityStatus = update.identityStatus
				await persistDisplayedKycIdentity(
					target,
					userId,
					txn.id,
					{
						...identityProfileSetFromUpdate(update, now),
						latestHypervergeTxnId: txn.id,
						...(update.bumpRetake ? { retakeCount: profileRow.retakeCount + 1 } : {}),
						...(update.identityStatus === "verified"
							? {
									governmentIdType: idTypeLabel,
									governmentIdValidUntil: expiryDate
										? new Date(`${expiryDate}T12:00:00.000Z`)
										: null,
								}
							: {}),
					},
					target.kind === "enp" ? clientRow : enpRow,
					tx
				)
			} else if (update.bumpRetake) {
				await persistDisplayedKycIdentity(
					target,
					userId,
					txn.id,
					{ retakeCount: profileRow.retakeCount + 1, updatedAt: now },
					undefined,
					tx
				)
			}

			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: userId,
				subOrgId: profileRow.subOrgId ?? null,
				eventType: "inhouse_kyc_decision",
				targetTable: "hyperverge_transactions",
				targetId: txn.id,
				payload: {
					provider: INHOUSE_KYC_PROVIDER,
					transactionId: reference,
					decision: result.decision,
					status: dbStatus,
					reasons: result.reasons ?? [],
					reasonCode: result.reason_code ?? null,
					idType: idTypeKey,
					identityStatus,
				},
				occurredAt: now,
			})
		})

		this.log.log(
			`QKYC_DECISION userId=${userId} transactionId=${reference} decision=${result.decision} identity=${identityStatus}`
		)
		try {
			this.events.emitToUser(userId, IDENTITY_UPDATED_EVENT, { transactionId: reference })
		} catch {
			/* best effort */
		}

		return {
			transactionId: reference,
			decision: unreadable ? "retake" : result.decision,
			status: hvStatus,
			identityStatus,
			reasons: Array.from(new Set((result.reasons ?? []).map(userFacingReason))),
			reasonCode: result.reason_code ?? null,
			nextAction: unreadable ? "retake_id_photo" : (result.next_action ?? null),
			retryAllowed: result.retry_allowed === true,
			userMessage: result.user_message ?? null,
			idType: idTypeLabel,
			expiryDate,
		}
	}
}
