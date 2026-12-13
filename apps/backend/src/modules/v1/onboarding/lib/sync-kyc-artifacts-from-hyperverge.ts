import { Logger } from "@nestjs/common"
import { and, eq } from "drizzle-orm"

import { hypervergeKycResultArchives, hypervergeTransactions } from "@repo/db/schema"

import {
	buildOcrJsonFromLogs,
	extractIdImagesFromLogs,
	extractKycAuditSignals,
	fetchImageBufferFromUrl,
	type KycAuditSignals,
	type KycOcrJson,
} from "@/services/hyperverge/hyperverge-kyc-artifacts"
import {
	HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS,
	sleepMs,
} from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	type HypervergeKycLogsService,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import type { FilesService } from "@/modules/v1/files/files.service"

import { logsHaveSettledApplicationStatus } from "./hyperverge-results-snapshot"
import { isHypervergeTxnPermanentlySkipped } from "./hyperverge-txn-not-found"
import { kycRetentionUntil } from "./kyc-audit-retention"

const log = new Logger("SyncKycArtifactsFromHyperverge")

/** Settled Results never gain images or OCR later, so stop the backfill after this many misses. */
export const KYC_ARTIFACTS_MAX_ATTEMPTS = 3

export type SyncKycArtifactsDeps = {
	kycLogs: HypervergeKycLogsService
	files: FilesService
}

export type SyncKycArtifactsResult = {
	synced: boolean
	frontFileId?: string
	backFileId?: string
	selfieFileId?: string
	skipReason?: "transaction_not_found"
}

export type KycDecisionAudit = {
	/** Stable per decision. A replay with the same key does not insert another raw result. */
	decisionKey: string
	applicationStatus: string
	reasonHint?: string | null
	/** `decision` always appends this key. `repair` appends only when the case has no archive yet. */
	mode: "decision" | "repair"
	/** Webhook path: a storage failure is logged and flagged, and never thrown. */
	swallowErrors?: boolean
}

function mergeTxnRaw(raw: unknown, extra: Record<string, unknown>): Record<string, unknown> {
	const prior =
		raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
	return { ...prior, ...extra }
}

function selfieMarkedUnavailable(raw: unknown): boolean {
	return (
		raw !== null &&
		raw !== undefined &&
		typeof raw === "object" &&
		!Array.isArray(raw) &&
		(raw as Record<string, unknown>).kycSelfieUnavailable === true
	)
}

function auditBookkeeping(
	raw: unknown,
	now: Date,
	extra: Record<string, unknown> = {}
): Record<string, unknown> {
	return mergeTxnRaw(raw, {
		kycAuditAttemptedAt: now.toISOString(),
		kycAuditSyncError: null,
		...extra,
	})
}

async function archiveDecision(args: {
	txnId: string
	audit: KycDecisionAudit
	rawResultJson: Record<string, unknown>
	now: Date
}): Promise<boolean> {
	if (args.audit.mode === "repair") {
		const [existing] = await db
			.select({ id: hypervergeKycResultArchives.id })
			.from(hypervergeKycResultArchives)
			.where(eq(hypervergeKycResultArchives.hypervergeTransactionId, args.txnId))
			.limit(1)
		if (existing) return false
	}
	await db
		.insert(hypervergeKycResultArchives)
		.values({
			hypervergeTransactionId: args.txnId,
			decisionKey: args.audit.decisionKey,
			applicationStatus: args.audit.applicationStatus,
			rawResultJson: args.rawResultJson,
			recordedAt: args.now,
		})
		.onConflictDoNothing({
			target: [
				hypervergeKycResultArchives.hypervergeTransactionId,
				hypervergeKycResultArchives.decisionKey,
			],
		})
	return true
}

async function decisionAlreadyArchived(txnId: string, decisionKey: string): Promise<boolean> {
	const [existing] = await db
		.select({ id: hypervergeKycResultArchives.id })
		.from(hypervergeKycResultArchives)
		.where(
			and(
				eq(hypervergeKycResultArchives.hypervergeTransactionId, txnId),
				eq(hypervergeKycResultArchives.decisionKey, decisionKey)
			)
		)
		.limit(1)
	return Boolean(existing)
}

async function flagAuditSyncError(txnId: string, error: unknown): Promise<void> {
	const [txn] = await db
		.select({ rawResponseJson: hypervergeTransactions.rawResponseJson })
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.id, txnId))
		.limit(1)
	if (!txn) return
	const now = new Date()
	await db
		.update(hypervergeTransactions)
		.set({
			rawResponseJson: mergeTxnRaw(txn.rawResponseJson, {
				kycAuditAttemptedAt: now.toISOString(),
				kycAuditSyncError: error instanceof Error ? error.message : String(error),
				kycAuditSyncErrorAt: now.toISOString(),
			}),
			updatedAt: now,
		})
		.where(eq(hypervergeTransactions.id, txnId))
}

function priorArtifactAttempts(raw: unknown): number {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return 0
	const n = Number((raw as Record<string, unknown>).kycArtifactsAttempts)
	return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * Count an unsuccessful pass; after the cap the backfill skips this transaction for good. A settled
 * payload that already lacks the artifacts gives up at once.
 */
function artifactMissPatch(raw: unknown, now: Date, settled = false): Record<string, unknown> {
	const attempts = priorArtifactAttempts(raw) + 1
	return mergeTxnRaw(raw, {
		kycArtifactsAttempts: attempts,
		...(settled || attempts >= KYC_ARTIFACTS_MAX_ATTEMPTS
			? {
					kycArtifactsUnavailable: "no_artifacts_in_results",
					kycArtifactsUnavailableAt: now.toISOString(),
				}
			: {}),
	})
}

async function uploadIdSide(args: {
	files: FilesService
	subOrgId: string
	userId: string
	url: string
	filename: string
	purpose?: "kyc_id" | "kyc_liveness"
}): Promise<string> {
	const fetched = await fetchImageBufferFromUrl(args.url)
	const { fileObjectId } = await args.files.uploadKycImageBuffer({
		subOrgId: args.subOrgId,
		ownerUserId: args.userId,
		buffer: fetched.buffer,
		mime: fetched.mime,
		originalName: `${args.filename}.${fetched.extension}`,
		purpose: args.purpose ?? "kyc_id",
	})
	return fileObjectId
}

/**
 * Copy ID images, the selfie, scores, and an append-only raw result into app storage.
 * A storage failure is thrown unless `audit.swallowErrors` is set.
 */
export async function syncKycArtifactsFromHyperverge(
	deps: SyncKycArtifactsDeps,
	args: {
		txnId: string
		userId: string
		hvTransactionId: string
		audit?: KycDecisionAudit
	}
): Promise<SyncKycArtifactsResult> {
	try {
		return await syncKycArtifactsInner(deps, args)
	} catch (error) {
		if (!args.audit?.swallowErrors) throw error
		log.warn(
			`KYC_AUDIT_SYNC_FAILED userId=${args.userId} transactionId=${args.hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
		)
		try {
			await flagAuditSyncError(args.txnId, error)
		} catch (flagError) {
			log.warn(
				`KYC_AUDIT_SYNC_FLAG_FAILED txnId=${args.txnId}: ${flagError instanceof Error ? flagError.message : String(flagError)}`
			)
		}
		return { synced: false }
	}
}

async function syncKycArtifactsInner(
	deps: SyncKycArtifactsDeps,
	args: {
		txnId: string
		userId: string
		hvTransactionId: string
		audit?: KycDecisionAudit
	}
): Promise<SyncKycArtifactsResult> {
	const [txn] = await db
		.select()
		.from(hypervergeTransactions)
		.where(eq(hypervergeTransactions.id, args.txnId))
		.limit(1)

	if (!txn) {
		log.warn(`KYC_ARTIFACTS_TXN_NOT_FOUND txnId=${args.txnId}`)
		return { synced: false }
	}

	const imagesStored = Boolean(txn.idImageFileId && txn.ocrJson)
	const selfieStored = Boolean(txn.selfieFileId) || selfieMarkedUnavailable(txn.rawResponseJson)
	if (imagesStored && !args.audit) {
		return {
			synced: true,
			frontFileId: txn.idImageFileId ?? undefined,
			backFileId: txn.idImageBackFileId ?? undefined,
			selfieFileId: txn.selfieFileId ?? undefined,
		}
	}
	if (imagesStored && selfieStored && args.audit?.mode === "decision") {
		if (await decisionAlreadyArchived(args.txnId, args.audit.decisionKey)) {
			return {
				synced: true,
				frontFileId: txn.idImageFileId ?? undefined,
				backFileId: txn.idImageBackFileId ?? undefined,
				selfieFileId: txn.selfieFileId ?? undefined,
			}
		}
	}
	if (imagesStored && selfieStored && args.audit?.mode === "repair") {
		const [existingArchive] = await db
			.select({ id: hypervergeKycResultArchives.id })
			.from(hypervergeKycResultArchives)
			.where(eq(hypervergeKycResultArchives.hypervergeTransactionId, args.txnId))
			.limit(1)
		if (existingArchive) {
			return {
				synced: true,
				frontFileId: txn.idImageFileId ?? undefined,
				backFileId: txn.idImageBackFileId ?? undefined,
				selfieFileId: txn.selfieFileId ?? undefined,
			}
		}
	}

	if (isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)) {
		if (
			args.audit?.mode === "decision" &&
			!(await decisionAlreadyArchived(args.txnId, args.audit.decisionKey))
		) {
			await archiveDecision({
				txnId: args.txnId,
				audit: args.audit,
				now: new Date(),
				rawResultJson: {
					source: "transaction_not_found",
					applicationStatus: args.audit.applicationStatus,
					reason: args.audit.reasonHint ?? null,
				},
			})
		}
		return { synced: false, skipReason: "transaction_not_found" }
	}

	let subOrgId: string
	try {
		subOrgId = await deps.files.ensureKycOwnerSubOrgId(args.userId)
	} catch (error) {
		log.warn(
			`KYC_ARTIFACTS_NO_SUB_ORG userId=${args.userId} txnId=${args.txnId}: ${error instanceof Error ? error.message : String(error)}`
		)
		return { synced: false }
	}

	let images: { front?: string; back?: string } = {}
	let ocrJson: KycOcrJson | null = null
	let signals: KycAuditSignals | null = null
	let latestLogs: unknown = null
	let logsReady = false
	let settled = false

	for (const [attempt, delay] of HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS.entries()) {
		if (delay > 0) await sleepMs(delay)

		try {
			// `/v1/output` carries only masked summary fields; ID images and per-module OCR live in
			// Link KYC module results, which the dedupe check has usually just stored.
			const logs = await deps.kycLogs.getKycLogs(args.hvTransactionId, {
				fresh: attempt > 0,
				needsImageUrls: true,
				requireModules: true,
			})
			latestLogs = logs
			images = extractIdImagesFromLogs(logs)
			signals = extractKycAuditSignals(logs)
			ocrJson = buildOcrJsonFromLogs(logs, args.hvTransactionId)
			settled = logsHaveSettledApplicationStatus(logs)
			if (ocrJson.modules.length > 0 || ocrJson.mergedFields || images.front || signals.selfieUrl) {
				logsReady = true
				if (attempt > 0) {
					log.log(
						`KYC_ARTIFACTS_LOGS_READY_AFTER_RETRY userId=${args.userId} transactionId=${args.hvTransactionId} attempt=${attempt + 1}`
					)
				}
				break
			}
			// Settled Results are served from the stored snapshot; waiting and re-reading cannot help.
			if (settled) break
		} catch (error) {
			if (error instanceof HypervergeRateLimitError) {
				throw error
			}
			if (error instanceof HypervergeTransactionNotFoundError) {
				const now = new Date()
				await db
					.update(hypervergeTransactions)
					.set({
						rawResponseJson: mergeTxnRaw(txn.rawResponseJson, {
							lastReconcileSkip: "transaction_not_found",
							lastReconcileSkipAt: now.toISOString(),
							kycArtifactsUnavailable: "transaction_not_found",
							kycArtifactsUnavailableAt: now.toISOString(),
						}),
						updatedAt: now,
					})
					.where(eq(hypervergeTransactions.id, args.txnId))
				log.warn(
					`KYC_ARTIFACTS_TRANSACTION_NOT_FOUND userId=${args.userId} transactionId=${args.hvTransactionId}`
				)
				if (args.audit?.mode === "decision") {
					await archiveDecision({
						txnId: args.txnId,
						audit: args.audit,
						now,
						rawResultJson: {
							source: "transaction_not_found",
							applicationStatus: args.audit.applicationStatus,
							reason: args.audit.reasonHint ?? null,
						},
					})
				}
				return { synced: false, skipReason: "transaction_not_found" }
			}
			log.warn(
				`KYC_ARTIFACTS_LOGS_ATTEMPT_FAILED userId=${args.userId} transactionId=${args.hvTransactionId} attempt=${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	if (!logsReady || !ocrJson) {
		const now = new Date()
		const rawResponseJson = args.audit
			? auditBookkeeping(artifactMissPatch(txn.rawResponseJson, now, settled), now, {
					...(settled ? { kycSelfieUnavailable: true } : {}),
				})
			: artifactMissPatch(txn.rawResponseJson, now, settled)
		await db
			.update(hypervergeTransactions)
			.set({ rawResponseJson, updatedAt: now })
			.where(eq(hypervergeTransactions.id, args.txnId))
		if (args.audit && (args.audit.mode === "decision" || settled)) {
			await archiveDecision({
				txnId: args.txnId,
				audit: args.audit,
				now,
				rawResultJson: {
					source: latestLogs ? "hyperverge_logs" : "decision_without_results",
					applicationStatus: args.audit.applicationStatus,
					reason: args.audit.reasonHint ?? signals?.decisionReason ?? null,
					logs: latestLogs,
				},
			})
		}
		log.warn(
			`KYC_ARTIFACTS_NO_LOGS userId=${args.userId} transactionId=${args.hvTransactionId} attempt=${rawResponseJson.kycArtifactsAttempts}${rawResponseJson.kycArtifactsUnavailable ? " giving_up=true" : ""}`
		)
		return { synced: false }
	}

	let frontFileId = txn.idImageFileId ?? undefined
	let backFileId = txn.idImageBackFileId ?? undefined
	let selfieFileId = txn.selfieFileId ?? undefined

	if (!frontFileId && images.front) {
		try {
			frontFileId = await uploadIdSide({
				files: deps.files,
				subOrgId,
				userId: args.userId,
				url: images.front,
				filename: "kyc-id-front",
			})
		} catch (error) {
			log.warn(
				`KYC_ARTIFACTS_FRONT_UPLOAD_FAILED userId=${args.userId} transactionId=${args.hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	if (!backFileId && images.back) {
		try {
			backFileId = await uploadIdSide({
				files: deps.files,
				subOrgId,
				userId: args.userId,
				url: images.back,
				filename: "kyc-id-back",
			})
		} catch (error) {
			log.warn(
				`KYC_ARTIFACTS_BACK_UPLOAD_FAILED userId=${args.userId} transactionId=${args.hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	if (!selfieFileId && signals?.selfieUrl) {
		try {
			selfieFileId = await uploadIdSide({
				files: deps.files,
				subOrgId,
				userId: args.userId,
				url: signals.selfieUrl,
				filename: "kyc-selfie",
				purpose: "kyc_liveness",
			})
		} catch (error) {
			log.warn(
				`KYC_ARTIFACTS_SELFIE_UPLOAD_FAILED userId=${args.userId} transactionId=${args.hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	const now = new Date()
	const fullySynced = Boolean(frontFileId && ocrJson)
	const selfieUnavailable = !signals?.selfieUrl && (settled || !images.front)
	const decisionReason = signals?.decisionReason ?? args.audit?.reasonHint ?? null
	const retentionUntil =
		args.audit && !txn.kycRetentionUntil
			? kycRetentionUntil(now, env.KYC_AUDIT_RETENTION_DAYS)
			: null
	let archived = false
	if (args.audit) {
		archived = await archiveDecision({
			txnId: args.txnId,
			audit: args.audit,
			now,
			rawResultJson: {
				source: "hyperverge_logs",
				applicationStatus: args.audit.applicationStatus,
				reason: decisionReason,
				logs: latestLogs,
			},
		})
	}
	const baseRaw = fullySynced
		? txn.rawResponseJson
		: artifactMissPatch(txn.rawResponseJson, now, settled && !images.front)

	await db
		.update(hypervergeTransactions)
		.set({
			...(frontFileId ? { idImageFileId: frontFileId } : {}),
			...(backFileId ? { idImageBackFileId: backFileId } : {}),
			...(selfieFileId ? { selfieFileId } : {}),
			ocrJson,
			...(signals?.faceMatchScore ? { faceMatchScore: signals.faceMatchScore } : {}),
			...(signals?.livenessScore ? { livenessScore: signals.livenessScore } : {}),
			...(signals?.idType ? { idType: signals.idType } : {}),
			...(decisionReason ? { decisionReason } : {}),
			...(archived ? { kycAuditRecordedAt: now } : {}),
			...(retentionUntil ? { kycRetentionUntil: retentionUntil } : {}),
			...(args.audit
				? {
						rawResponseJson: auditBookkeeping(baseRaw, now, {
							...(selfieUnavailable ? { kycSelfieUnavailable: true } : {}),
						}),
					}
				: fullySynced
					? {}
					: {
							rawResponseJson: artifactMissPatch(
								txn.rawResponseJson,
								now,
								settled && !images.front
							),
						}),
			...(fullySynced ? { kycArtifactsSyncedAt: now } : {}),
			updatedAt: now,
		})
		.where(eq(hypervergeTransactions.id, args.txnId))

	if (fullySynced) {
		log.log(
			`KYC_ARTIFACTS_SYNCED userId=${args.userId} transactionId=${args.hvTransactionId} frontFileId=${frontFileId}${backFileId ? ` backFileId=${backFileId}` : ""}${selfieFileId ? ` selfieFileId=${selfieFileId}` : ""}`
		)
	}

	return {
		synced: fullySynced,
		frontFileId,
		backFileId,
		selfieFileId,
	}
}
