import {
	BadRequestException,
	ConflictException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, desc, eq, isNull, or, sql } from "drizzle-orm"
import type { Readable } from "node:stream"

import { auditEvents, clientProfiles, enpProfiles, fileObjects, hypervergeTransactions, users } from "@repo/db/schema"

import { qkycFeedback, qkycIdTypeLabel, qkycOversightStats } from "@/services/qkyc/qkyc.client"
import { db } from "@/common/database/database.client"
import { EventsService } from "@/modules/v1/events/events.service"
import { FILE_STORAGE_ADAPTER, type FileStorageAdapter } from "@/modules/v1/files/file-storage.adapter"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import { persistDisplayedKycIdentity, resolveDisplayedKycTarget } from "./lib/displayed-kyc-identity"
import { INHOUSE_KYC_PROVIDER } from "./lib/inhouse-kyc-txn"
import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./lib/resolve-hyperverge-identity-profile-update"

/** Reviewer of an in-house eKYC case: a notario.ph admin (session) or Hyper Q (bot API token). */
export type InhouseKycReviewer = { type: "admin"; userId: string } | { type: "hyperq"; name: string }

export type InhouseKycReviewDecisionInput = {
	decision: "approve" | "decline"
	reason: string
	reasonCodes?: string[]
	/** Required to change a case the engine (or a reviewer) already decided: an oversight correction. */
	correction?: boolean
}

export const INHOUSE_KYC_REVIEW_AUDIT_EVENT = "inhouse_kyc_review_decision"
const IDENTITY_UPDATED_EVENT = "identity:updated"
const REASON_CODES = new Set([
	"id_valid",
	"face_match_ok",
	"liveness_ok",
	"id_expired",
	"id_unreadable",
	"id_not_accepted",
	"face_mismatch",
	"liveness_failed",
	"screen_recapture",
	"photocopy",
	"tampered",
	"wrong_side",
	"other",
])

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

const inhouseOnly = sql`${hypervergeTransactions.rawResponseJson}->>'provider' = ${INHOUSE_KYC_PROVIDER}`

function caseState(status: string, raw: unknown): "review" | "approved" | "declined" | "retake" | "error" | "started" {
	const app = isRecord(raw) ? String(raw.applicationStatus ?? "") : ""
	if (app === "retake") return "retake"
	if (status === "needs_review") return "review"
	if (status === "success") return "approved"
	if (status === "started") return "started"
	if (status === "fail") return isRecord(raw) && raw.qkycError ? "error" : "declined"
	return "declined"
}

@Injectable()
export class InhouseKycReviewService {
	private readonly log = new Logger(InhouseKycReviewService.name)

	constructor(
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter,
		private readonly events: EventsService
	) {}

	async list(opts: { state?: string; limit?: number; offset?: number }) {
		const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200)
		const offset = Math.max(Number(opts.offset) || 0, 0)
		const state = opts.state ?? "review"
		const where =
			state === "review"
				? and(inhouseOnly, eq(hypervergeTransactions.status, "needs_review"), isNull(hypervergeTransactions.deletedAt))
				: state === "decided"
					? and(
							inhouseOnly,
							sql`${hypervergeTransactions.status} in ('success','fail')`,
							isNull(hypervergeTransactions.deletedAt)
						)
					: and(inhouseOnly, isNull(hypervergeTransactions.deletedAt))
		const rows = await db
			.select({
				id: hypervergeTransactions.id,
				transactionId: hypervergeTransactions.hvTransactionId,
				status: hypervergeTransactions.status,
				raw: hypervergeTransactions.rawResponseJson,
				createdAt: hypervergeTransactions.createdAt,
				updatedAt: hypervergeTransactions.updatedAt,
				userId: hypervergeTransactions.userId,
				userName: users.name,
				userEmail: users.email,
			})
			.from(hypervergeTransactions)
			.innerJoin(users, eq(users.id, hypervergeTransactions.userId))
			.where(where)
			.orderBy(desc(hypervergeTransactions.createdAt))
			.limit(limit)
			.offset(offset)
		const [{ n } = { n: 0 }] = await db
			.select({ n: sql<number>`count(*)::int` })
			.from(hypervergeTransactions)
			.where(and(inhouseOnly, eq(hypervergeTransactions.status, "needs_review"), isNull(hypervergeTransactions.deletedAt)))
		return {
			openReviews: Number(n),
			items: rows.map(r => {
				const raw = isRecord(r.raw) ? r.raw : {}
				const q = isRecord(raw.qkyc) ? raw.qkyc : {}
				const history = Array.isArray(raw.reviewHistory) ? raw.reviewHistory : []
				return {
					id: r.id,
					transactionId: r.transactionId,
					state: caseState(r.status, raw),
					user: { id: r.userId, name: r.userName, email: r.userEmail },
					idType: qkycIdTypeLabel(typeof q.idType === "string" ? q.idType : null),
					engineDecision: typeof q.decision === "string" ? q.decision : null,
					reasons: Array.isArray(q.reasons) ? q.reasons : [],
					flags: Array.isArray(q.flags) ? q.flags : [],
					capturedVia: raw.capturedVia ?? "web",
					lastReview: history.length ? history[history.length - 1] : null,
					createdAt: r.createdAt.toISOString(),
					updatedAt: r.updatedAt.toISOString(),
				}
			}),
		}
	}

	private async load(id: string) {
		const [row] = await db
			.select()
			.from(hypervergeTransactions)
			.where(and(or(eq(hypervergeTransactions.id, id), eq(hypervergeTransactions.hvTransactionId, id)), inhouseOnly))
			.limit(1)
		if (!row) throw new NotFoundException("In-house eKYC case not found.")
		return row
	}

	async detail(id: string) {
		const row = await this.load(id)
		const [u] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, row.userId)).limit(1)
		const raw = isRecord(row.rawResponseJson) ? row.rawResponseJson : {}
		const ocr = isRecord(row.ocrJson) ? row.ocrJson : {}
		const q = isRecord(raw.qkyc) ? raw.qkyc : {}
		return {
			id: row.id,
			transactionId: row.hvTransactionId,
			state: caseState(row.status, raw),
			user: { id: row.userId, name: u?.name ?? null, email: u?.email ?? null },
			capturedVia: raw.capturedVia ?? "web",
			engine: {
				decisionId: q.decisionId ?? null,
				decision: q.decision ?? null,
				reasons: q.reasons ?? [],
				flags: q.flags ?? [],
				idType: qkycIdTypeLabel(typeof q.idType === "string" ? q.idType : null),
				expiryDate: q.expiryDate ?? null,
				faceMatch: q.faceMatch ?? null,
				liveness: q.liveness ?? null,
				scList: q.scList ?? null,
				quality: q.quality ?? null,
				tamper: q.tamper ?? null,
				back: q.back ?? null,
				classifier: q.classifier ?? null,
			},
			extracted: isRecord(ocr.mergedFields) ? ocr.mergedFields : {},
			images: {
				idFront: !!row.idImageFileId,
				idBack: !!row.idImageBackFileId,
				selfie: !!row.selfieFileId,
			},
			reviewHistory: Array.isArray(raw.reviewHistory) ? raw.reviewHistory : [],
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async image(id: string, slot: string): Promise<{ stream: Readable; contentType: string; contentLength: number }> {
		const row = await this.load(id)
		const fileId =
			slot === "id-front" ? row.idImageFileId : slot === "id-back" ? row.idImageBackFileId : slot === "selfie" ? row.selfieFileId : null
		if (!fileId) throw new NotFoundException("No such image on this case.")
		const [f] = await db
			.select({ bucket: fileObjects.bucket, key: fileObjects.s3Key })
			.from(fileObjects)
			.where(eq(fileObjects.id, fileId))
			.limit(1)
		if (!f) throw new NotFoundException("Image not found.")
		return this.storage.openReadStream(f.bucket, f.key)
	}

	async decide(id: string, input: InhouseKycReviewDecisionInput, reviewer: InhouseKycReviewer) {
		if (input?.decision !== "approve" && input?.decision !== "decline")
			throw new BadRequestException("decision must be approve or decline")
		const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 2000) : ""
		if (reason.length < 3) throw new BadRequestException("Give a reason for the decision.")
		const reasonCodes = (Array.isArray(input.reasonCodes) ? input.reasonCodes : [])
			.map(c => String(c))
			.filter(c => REASON_CODES.has(c))
			.slice(0, 10)
		const row = await this.load(id)
		const raw = isRecord(row.rawResponseJson) ? row.rawResponseJson : {}
		const state = caseState(row.status, raw)
		if (state === "started" || state === "error" || state === "retake")
			throw new ConflictException("This attempt has no engine decision to review.")
		const finalLabel = input.decision === "approve" ? ("approved" as const) : ("declined" as const)
		const isCorrection = state !== "review"
		if (isCorrection && !input.correction)
			throw new ConflictException("This case is already " + state + ". Send correction=true to change it.")
		if (isCorrection && state === finalLabel) throw new ConflictException("The case is already " + state + ".")

		const hvStatus = finalLabel === "approved" ? "manually_approved" : "manually_declined"
		const dbStatus = mapHypervergeStatusToDbStatus(hvStatus)
		const now = new Date()
		const q = isRecord(raw.qkyc) ? raw.qkyc : {}
		const ocr = isRecord(row.ocrJson) ? row.ocrJson : {}
		const fields = isRecord(ocr.mergedFields) ? ocr.mergedFields : {}
		const actorUserId = reviewer.type === "admin" ? reviewer.userId : null
		const entry = {
			action: isCorrection ? "correction" : "review_decision",
			decision: finalLabel,
			previousState: state,
			engineDecision: q.decision ?? null,
			reviewerType: reviewer.type,
			reviewer: reviewer.type === "admin" ? reviewer.userId : reviewer.name,
			reason,
			reasonCodes,
			at: now.toISOString(),
		}
		let identityStatus: string = "preserved"
		let profileTouched = false
		await db.transaction(async tx => {
			const history = Array.isArray(raw.reviewHistory) ? raw.reviewHistory : []
			await tx
				.update(hypervergeTransactions)
				.set({
					status: dbStatus,
					rawResponseJson: { ...raw, applicationStatus: hvStatus, reviewHistory: [...history, entry] },
					verifiedByUserId: actorUserId,
					verifiedAt: now,
					adminNotes: reason,
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, row.id))

			const [enpRow] = await tx.select().from(enpProfiles).where(eq(enpProfiles.userId, row.userId)).limit(1)
			const [clientRow] = await tx.select().from(clientProfiles).where(eq(clientProfiles.userId, row.userId)).limit(1)
			const target = await resolveDisplayedKycTarget(row.userId, enpRow, clientRow, tx)
			// Only the user's latest attempt may change their identity status; older ones just get the label.
			if (target && target.row.latestHypervergeTxnId === row.id) {
				const update = resolveHypervergeIdentityProfileUpdate(hvStatus, target.row, {
					workflowKind: "onboarding",
					webhookReceivedAt: now,
					sdkCallbackAt: now,
					now,
					reviewerApproved: finalLabel === "approved",
					txnCreatedAt: row.createdAt,
				})
				if (update.apply) {
					identityStatus = update.identityStatus
					profileTouched = true
					const idTypeLabel = typeof fields.idType === "string" ? fields.idType : null
					const expiry = typeof fields.expiryDate === "string" ? fields.expiryDate : null
					await persistDisplayedKycIdentity(
						target,
						row.userId,
						row.id,
						{
							...identityProfileSetFromUpdate(update, now),
							latestHypervergeTxnId: row.id,
							...(update.identityStatus === "verified"
								? {
										governmentIdType: idTypeLabel,
										governmentIdValidUntil: expiry ? new Date(expiry + "T12:00:00.000Z") : null,
									}
								: {}),
						},
						target.kind === "enp" ? clientRow : enpRow,
						tx
					)
				}
			}
			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId,
				subOrgId: target?.row.subOrgId ?? null,
				eventType: INHOUSE_KYC_REVIEW_AUDIT_EVENT,
				targetTable: "hyperverge_transactions",
				targetId: row.id,
				payload: { ...entry, transactionId: row.hvTransactionId, identityStatus, profileTouched },
				occurredAt: now,
			})
		})

		// Oversight loop: the label becomes a training example in qkyc (best effort, recorded on the case).
		let feedback: Record<string, unknown> | { error: string } | null = null
		const decisionId = typeof q.decisionId === "string" ? q.decisionId : null
		if (decisionId) {
			try {
				feedback = await qkycFeedback({
					decision_id: decisionId,
					reference: row.hvTransactionId,
					final_label: finalLabel,
					previous_label: state === "approved" || state === "declined" ? state : null,
					engine_decision: typeof q.decision === "string" ? q.decision : null,
					reviewer: { type: reviewer.type, id: reviewer.type === "admin" ? reviewer.userId : reviewer.name },
					reason,
					reason_codes: reasonCodes,
					id_type: typeof q.idType === "string" ? q.idType : null,
				})
			} catch (error) {
				feedback = { error: error instanceof Error ? error.message.slice(0, 200) : "feedback failed" }
				this.log.warn("QKYC_FEEDBACK_FAILED case=" + row.id + ": " + (feedback as { error: string }).error)
			}
			const [cur] = await db
				.select({ raw: hypervergeTransactions.rawResponseJson })
				.from(hypervergeTransactions)
				.where(eq(hypervergeTransactions.id, row.id))
				.limit(1)
			const curRaw = isRecord(cur?.raw) ? cur.raw : {}
			await db
				.update(hypervergeTransactions)
				.set({ rawResponseJson: { ...curRaw, lastFeedback: { at: new Date().toISOString(), result: feedback } } })
				.where(eq(hypervergeTransactions.id, row.id))
		}
		try {
			if (profileTouched) this.events.emitToUser(row.userId, IDENTITY_UPDATED_EVENT, { transactionId: row.hvTransactionId })
		} catch {
			/* best effort */
		}
		this.log.log(
			"QKYC_REVIEW case=" + row.id + " decision=" + finalLabel + " by=" + reviewer.type + " correction=" + isCorrection + " identity=" + identityStatus
		)
		return {
			id: row.id,
			state: finalLabel,
			correction: isCorrection,
			identityStatus,
			profileUpdated: profileTouched,
			trainingLabelStored: !!feedback && !("error" in feedback),
		}
	}

	async stats(days: number) {
		let engine: Record<string, unknown> | { error: string }
		try {
			engine = await qkycOversightStats(days)
		} catch (error) {
			engine = { error: error instanceof Error ? error.message.slice(0, 200) : "unavailable" }
		}
		const [{ n } = { n: 0 }] = await db
			.select({ n: sql<number>`count(*)::int` })
			.from(hypervergeTransactions)
			.where(and(inhouseOnly, eq(hypervergeTransactions.status, "needs_review"), isNull(hypervergeTransactions.deletedAt)))
		return { openReviews: Number(n), engine }
	}
}
