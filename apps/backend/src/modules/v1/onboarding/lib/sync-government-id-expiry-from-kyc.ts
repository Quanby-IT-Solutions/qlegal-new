import { Logger } from "@nestjs/common"

import {
	deriveGovernmentIdExpiryKind,
	formatGovernmentIdTypeLabel,
	type GovernmentIdExpiryKind,
} from "@/services/hyperverge/government-id-type-label"
import {
	HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS,
	sleepMs,
} from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	type HypervergeKycLogsService,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	extractExpiryDateFromLogs,
	extractIdTypeFromLogs,
	pickOcrFieldsFromLogs,
} from "@/services/hyperverge/hyperverge-kyc-ocr"
import { releaseClearedGovernmentIdIntakeHolds } from "@/modules/v1/auth-profile/lib/government-id-intake-hold"

import { loadKycProfilePair, persistKycIdentityPatch } from "./displayed-kyc-identity"
import { logsHaveSettledApplicationStatus } from "./hyperverge-results-snapshot"
import { isHypervergeTxnPermanentlySkippedByHvId } from "./hyperverge-txn-not-found"

const log = new Logger("SyncGovernmentIdExpiryFromKyc")

const sleep = sleepMs

export type SyncGovernmentIdExpiryResult = {
	saved: boolean
	expiryYmd: string | null
	typeLabel: string | null
	expiryKind: GovernmentIdExpiryKind
	transactionNotFound?: boolean
}

type ResolvedGovernmentIdFromLogs = {
	expiryYmd: string | null
	typeLabel: string | null
	expiryKind: GovernmentIdExpiryKind
	hadOcr: boolean
	transactionNotFound?: boolean
}

async function resolveGovernmentIdFromLogs(
	kycLogs: HypervergeKycLogsService,
	hvTransactionId: string,
	userId: string
): Promise<ResolvedGovernmentIdFromLogs> {
	if (await isHypervergeTxnPermanentlySkippedByHvId(hvTransactionId)) {
		return {
			expiryYmd: null,
			typeLabel: null,
			expiryKind: "unknown",
			hadOcr: false,
			transactionNotFound: true,
		}
	}

	let lastHadOcr = false
	let lastTypeLabel: string | null = null
	let lastExpiryYmd: string | null = null

	for (const [attempt, delay] of HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS.entries()) {
		if (delay > 0) await sleep(delay)

		try {
			const logs = await kycLogs.getKycLogs(hvTransactionId)
			const ocr = pickOcrFieldsFromLogs(logs)
			if (ocr) lastHadOcr = true

			const typeLabel: string | null =
				formatGovernmentIdTypeLabel(extractIdTypeFromLogs(logs)) ?? lastTypeLabel
			if (typeLabel) lastTypeLabel = typeLabel

			const expiryYmd: string | null = extractExpiryDateFromLogs(logs) ?? lastExpiryYmd
			if (expiryYmd) lastExpiryYmd = expiryYmd

			if (expiryYmd) {
				if (attempt > 0) {
					log.log(
						`GOV_ID_EXPIRY_OCR_READY_AFTER_RETRY userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}`
					)
				}
				return {
					expiryYmd,
					typeLabel: lastTypeLabel,
					expiryKind: deriveGovernmentIdExpiryKind({ expiryYmd, typeLabel: lastTypeLabel }),
					hadOcr: lastHadOcr,
				}
			}

			// OCR is in, so this ID just has no expiry (e.g. PhilID). A settled status is served from the
			// stored snapshot, so re-reading cannot add OCR either.
			if (lastHadOcr) {
				log.log(`GOV_ID_EXPIRY_NOT_IN_OCR userId=${userId} transactionId=${hvTransactionId}`)
				break
			}
			if (logsHaveSettledApplicationStatus(logs)) break
		} catch (error) {
			if (error instanceof HypervergeTransactionNotFoundError) {
				log.warn(
					`GOV_ID_EXPIRY_TRANSACTION_NOT_FOUND userId=${userId} transactionId=${hvTransactionId}`
				)
				return {
					expiryYmd: null,
					typeLabel: null,
					expiryKind: "unknown",
					hadOcr: false,
					transactionNotFound: true,
				}
			}
			if (error instanceof HypervergeRateLimitError) {
				log.warn(
					`GOV_ID_EXPIRY_LOGS_RATE_LIMITED userId=${userId} transactionId=${hvTransactionId}`
				)
				break
			}
			log.warn(
				`GOV_ID_EXPIRY_LOGS_ATTEMPT_FAILED userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	if (!lastHadOcr) {
		log.warn(`GOV_ID_EXPIRY_NO_OCR userId=${userId} transactionId=${hvTransactionId}`)
	}

	return {
		expiryYmd: lastExpiryYmd,
		typeLabel: lastTypeLabel,
		expiryKind: deriveGovernmentIdExpiryKind({
			expiryYmd: lastExpiryYmd,
			typeLabel: lastTypeLabel,
		}),
		hadOcr: lastHadOcr,
	}
}

/**
 * After successful onboarding KYC, fetch HyperVerge OCR and persist government ID
 * type + expiration kind/date onto the user's profile.
 */
export async function syncGovernmentIdExpiryFromKyc(
	kycLogs: HypervergeKycLogsService,
	userId: string,
	hvTransactionId: string
): Promise<SyncGovernmentIdExpiryResult> {
	try {
		const resolved = await resolveGovernmentIdFromLogs(kycLogs, hvTransactionId, userId)
		if (resolved.transactionNotFound) {
			return {
				saved: false,
				expiryYmd: null,
				typeLabel: null,
				expiryKind: "unknown",
				transactionNotFound: true,
			}
		}
		const now = new Date()
		const validUntil =
			resolved.expiryKind === "dated" && resolved.expiryYmd
				? new Date(`${resolved.expiryYmd}T12:00:00.000Z`)
				: null

		const dated = resolved.expiryKind === "dated" && resolved.expiryYmd
		const patch = {
			governmentIdValidUntil: validUntil,
			governmentIdType: resolved.typeLabel,
			governmentIdExpiryKind: resolved.expiryKind,
			governmentIdExpiryNoticeDismissals: [] as string[],
			governmentIdExpiryNoticeSnoozeUntil: null,
			// A later KYC with no date is reviewed again. A dated ID clears the queue.
			governmentIdReviewStatus: dated ? null : ("pending" as const),
			governmentIdReviewNote: null,
			governmentIdReviewedAt: null,
			governmentIdReviewedByUserId: null,
			updatedAt: now,
		}

		const { target } = await loadKycProfilePair(userId)
		if (!target) {
			log.warn(`GOV_ID_EXPIRY_NO_PROFILE userId=${userId}`)
			return {
				saved: false,
				expiryYmd: resolved.expiryYmd,
				typeLabel: resolved.typeLabel,
				expiryKind: resolved.expiryKind,
			}
		}

		await persistKycIdentityPatch(target.kind, userId, patch)
		await releaseClearedGovernmentIdIntakeHolds(now)

		log.log(
			`GOV_ID_SYNCED_FROM_KYC userId=${userId} transactionId=${hvTransactionId} type=${resolved.typeLabel ?? "null"} kind=${resolved.expiryKind} expiry=${resolved.expiryYmd ?? "null"}`
		)
		return {
			saved: true,
			expiryYmd: resolved.expiryYmd,
			typeLabel: resolved.typeLabel,
			expiryKind: resolved.expiryKind,
		}
	} catch (error) {
		log.warn(
			`GOV_ID_EXPIRY_SYNC_FAILED userId=${userId} transactionId=${hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
		)
		return { saved: false, expiryYmd: null, typeLabel: null, expiryKind: "unknown" }
	}
}
