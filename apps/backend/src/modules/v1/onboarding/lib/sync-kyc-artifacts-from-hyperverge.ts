import { Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { hypervergeTransactions } from "@repo/db/schema"

import {
	buildOcrJsonFromLogs,
	extractIdImagesFromLogs,
	fetchImageBufferFromUrl,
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
import type { FilesService } from "@/modules/v1/files/files.service"

import { logsHaveSettledApplicationStatus } from "./hyperverge-results-snapshot"
import { isHypervergeTxnPermanentlySkipped } from "./hyperverge-txn-not-found"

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
	skipReason?: "transaction_not_found"
}

function mergeTxnRaw(raw: unknown, extra: Record<string, unknown>): Record<string, unknown> {
	const prior =
		raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
	return { ...prior, ...extra }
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
}): Promise<string> {
	const fetched = await fetchImageBufferFromUrl(args.url)
	const { fileObjectId } = await args.files.uploadKycImageBuffer({
		subOrgId: args.subOrgId,
		ownerUserId: args.userId,
		buffer: fetched.buffer,
		mime: fetched.mime,
		originalName: `${args.filename}.${fetched.extension}`,
		purpose: "kyc_id",
	})
	return fileObjectId
}

/**
 * After successful onboarding KYC, fetch HyperVerge logs and persist ID images to S3
 * plus structured OCR JSON on the transaction row.
 */
export async function syncKycArtifactsFromHyperverge(
	deps: SyncKycArtifactsDeps,
	args: {
		txnId: string
		userId: string
		hvTransactionId: string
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

	if (txn.idImageFileId && txn.ocrJson) {
		return {
			synced: true,
			frontFileId: txn.idImageFileId,
			backFileId: txn.idImageBackFileId ?? undefined,
		}
	}

	if (isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)) {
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
			images = extractIdImagesFromLogs(logs)
			ocrJson = buildOcrJsonFromLogs(logs, args.hvTransactionId)
			settled = logsHaveSettledApplicationStatus(logs)
			if (ocrJson.modules.length > 0 || ocrJson.mergedFields || images.front) {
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
				return { synced: false, skipReason: "transaction_not_found" }
			}
			log.warn(
				`KYC_ARTIFACTS_LOGS_ATTEMPT_FAILED userId=${args.userId} transactionId=${args.hvTransactionId} attempt=${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	if (!logsReady || !ocrJson) {
		const now = new Date()
		const rawResponseJson = artifactMissPatch(txn.rawResponseJson, now, settled)
		await db
			.update(hypervergeTransactions)
			.set({ rawResponseJson, updatedAt: now })
			.where(eq(hypervergeTransactions.id, args.txnId))
		log.warn(
			`KYC_ARTIFACTS_NO_LOGS userId=${args.userId} transactionId=${args.hvTransactionId} attempt=${rawResponseJson.kycArtifactsAttempts}${rawResponseJson.kycArtifactsUnavailable ? " giving_up=true" : ""}`
		)
		return { synced: false }
	}

	let frontFileId = txn.idImageFileId ?? undefined
	let backFileId = txn.idImageBackFileId ?? undefined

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

	const now = new Date()
	const fullySynced = Boolean(frontFileId && ocrJson)

	await db
		.update(hypervergeTransactions)
		.set({
			...(frontFileId ? { idImageFileId: frontFileId } : {}),
			...(backFileId ? { idImageBackFileId: backFileId } : {}),
			ocrJson,
			...(fullySynced
				? { kycArtifactsSyncedAt: now }
				: {
						rawResponseJson: artifactMissPatch(
							txn.rawResponseJson,
							now,
							settled && !images.front
						),
					}),
			updatedAt: now,
		})
		.where(eq(hypervergeTransactions.id, args.txnId))

	if (fullySynced) {
		log.log(
			`KYC_ARTIFACTS_SYNCED userId=${args.userId} transactionId=${args.hvTransactionId} frontFileId=${frontFileId}${backFileId ? ` backFileId=${backFileId}` : ""}`
		)
	}

	return {
		synced: fullySynced,
		frontFileId,
		backFileId,
	}
}
