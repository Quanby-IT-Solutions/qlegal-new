import { Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"

import { auditEvents, clientProfiles, enpProfiles, userIdentityNames, users } from "@repo/db/schema"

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
	extractLegalNameFromLogs,
	pickOcrFieldsFromLogs,
	type LegalNameFromOcr,
} from "@/services/hyperverge/hyperverge-kyc-ocr"
import { db } from "@/common/database/database.client"

import { logsHaveSettledApplicationStatus } from "./hyperverge-results-snapshot"
import { isHypervergeTxnPermanentlySkippedByHvId } from "./hyperverge-txn-not-found"

const log = new Logger("SyncPlatformNameFromKyc")

const sleep = sleepMs

export type SyncPlatformNameResult = {
	saved: boolean
	displayName: string | null
	transactionNotFound?: boolean
}

type ResolvedLegalNameFromLogs = {
	legalName: LegalNameFromOcr | null
	transactionNotFound?: boolean
}

async function resolveLegalNameFromLogs(
	kycLogs: HypervergeKycLogsService,
	hvTransactionId: string,
	userId: string
): Promise<ResolvedLegalNameFromLogs> {
	if (await isHypervergeTxnPermanentlySkippedByHvId(hvTransactionId)) {
		return { legalName: null, transactionNotFound: true }
	}

	let lastHadOcr = false

	for (const [attempt, delay] of HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS.entries()) {
		if (delay > 0) await sleep(delay)

		try {
			const logs = await kycLogs.getKycLogs(hvTransactionId)
			const ocr = pickOcrFieldsFromLogs(logs)
			if (ocr) lastHadOcr = true

			const legalName = extractLegalNameFromLogs(logs)
			if (legalName) {
				if (attempt > 0) {
					log.log(
						`PLATFORM_NAME_OCR_READY_AFTER_RETRY userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}`
					)
				}
				return { legalName }
			}

			if (lastHadOcr) {
				log.warn(
					`PLATFORM_NAME_NOT_IN_OCR userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}`
				)
				return { legalName: null }
			}
			if (logsHaveSettledApplicationStatus(logs)) return { legalName: null }
		} catch (error) {
			if (error instanceof HypervergeTransactionNotFoundError) {
				log.warn(
					`PLATFORM_NAME_TRANSACTION_NOT_FOUND userId=${userId} transactionId=${hvTransactionId}`
				)
				return { legalName: null, transactionNotFound: true }
			}
			if (error instanceof HypervergeRateLimitError) {
				log.warn(
					`PLATFORM_NAME_LOGS_RATE_LIMITED userId=${userId} transactionId=${hvTransactionId}`
				)
				return { legalName: null }
			}
			log.warn(
				`PLATFORM_NAME_LOGS_ATTEMPT_FAILED userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	log.warn(`PLATFORM_NAME_NO_OCR userId=${userId} transactionId=${hvTransactionId}`)
	return { legalName: null }
}

function namesMatch(previous: string, next: string): boolean {
	return (
		previous.trim().replace(/\s+/g, " ").toLowerCase() ===
		next.trim().replace(/\s+/g, " ").toLowerCase()
	)
}

/**
 * After successful onboarding KYC, fetch HyperVerge OCR and overwrite platform
 * display name (`users.name` + client/ENP profile name parts).
 */
export async function syncPlatformNameFromKyc(
	kycLogs: HypervergeKycLogsService,
	userId: string,
	hvTransactionId: string
): Promise<SyncPlatformNameResult> {
	try {
		const resolved = await resolveLegalNameFromLogs(kycLogs, hvTransactionId, userId)
		if (resolved.transactionNotFound) {
			return { saved: false, displayName: null, transactionNotFound: true }
		}
		const legalName = resolved.legalName
		if (!legalName) {
			return { saved: false, displayName: null }
		}

		const [userRow] = await db
			.select({
				name: users.name,
			})
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		if (!userRow) {
			log.warn(`PLATFORM_NAME_NO_USER userId=${userId}`)
			return { saved: false, displayName: null }
		}

		const previousName = userRow.name
		if (namesMatch(previousName, legalName.displayName)) {
			return { saved: false, displayName: legalName.displayName }
		}

		// Once the application-owned identity exists, OCR is evidence only. A user-entered
		// or admin-corrected canonical name must never be silently replaced by OCR parsing.
		const [canonicalName] = await db
			.select({ userId: userIdentityNames.userId })
			.from(userIdentityNames)
			.where(eq(userIdentityNames.userId, userId))
			.limit(1)
		if (canonicalName) {
			log.log(
				`PLATFORM_NAME_OCR_PRESERVED_CANONICAL userId=${userId} transactionId=${hvTransactionId}`
			)
			return { saved: false, displayName: legalName.displayName }
		}

		const now = new Date()
		const [enp] = await db
			.select({
				userId: enpProfiles.userId,
				subOrgId: enpProfiles.subOrgId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		const [client] = await db
			.select({
				userId: clientProfiles.userId,
				subOrgId: clientProfiles.subOrgId,
			})
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)

		if (!enp && !client) {
			log.warn(`PLATFORM_NAME_NO_PROFILE userId=${userId}`)
			return { saved: false, displayName: null }
		}

		await db.transaction(async tx => {
			await tx
				.update(users)
				.set({ name: legalName.displayName, updatedAt: now })
				.where(eq(users.id, userId))

			const namePatch = {
				firstName: legalName.firstName,
				middleName: legalName.middleName,
				lastName: legalName.lastName,
				updatedAt: now,
			}

			if (enp) {
				await tx.update(enpProfiles).set(namePatch).where(eq(enpProfiles.userId, userId))
			}
			if (client) {
				await tx.update(clientProfiles).set(namePatch).where(eq(clientProfiles.userId, userId))
			}

			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: userId,
				subOrgId: enp?.subOrgId ?? client?.subOrgId ?? null,
				eventType: "identity_name_synced_from_kyc",
				targetTable: "users",
				targetId: userId,
				payload: {
					previousName,
					newName: legalName.displayName,
					transactionId: hvTransactionId,
				},
				occurredAt: now,
			})
		})

		log.log(
			`PLATFORM_NAME_SAVED_FROM_KYC userId=${userId} transactionId=${hvTransactionId} previous=${JSON.stringify(previousName)} new=${JSON.stringify(legalName.displayName)}`
		)
		return { saved: true, displayName: legalName.displayName }
	} catch (error) {
		log.warn(
			`PLATFORM_NAME_SYNC_FAILED userId=${userId} transactionId=${hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
		)
		return { saved: false, displayName: null }
	}
}
