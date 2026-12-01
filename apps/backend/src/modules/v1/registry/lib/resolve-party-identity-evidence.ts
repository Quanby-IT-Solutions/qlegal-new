import { and, desc, eq, inArray } from "drizzle-orm"

import type { RegistryAct } from "@repo/contracts"
import {
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	meetingSignatureRequests,
	users,
} from "@repo/db/schema"

import {
	formatGovernmentIdTypeLabel,
	readHypervergeTransactionDocumentType,
} from "@/services/hyperverge/government-id-type-label"
import type { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	extractIdCountryFromLogs,
	extractIdTypeFromLogs,
} from "@/services/hyperverge/hyperverge-kyc-ocr"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import { isHypervergeTxnPermanentlySkipped } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"

type KycTxnRow = {
	id: string
	userId: string
	hvTransactionId: string
	rawResponseJson: unknown
}

async function resolveIdTypeFromTxn(
	kycLogs: HypervergeKycLogsService,
	txn: Pick<KycTxnRow, "hvTransactionId" | "rawResponseJson">
): Promise<string | null> {
	if (isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)) {
		return formatGovernmentIdTypeLabel(
			readHypervergeTransactionDocumentType(txn.rawResponseJson)
		)
	}

	try {
		const logs = await kycLogs.getKycLogs(txn.hvTransactionId)
		const country = extractIdCountryFromLogs(logs)
		const fromLogs = formatGovernmentIdTypeLabel(extractIdTypeFromLogs(logs), { country })
		if (fromLogs) return fromLogs
		return formatGovernmentIdTypeLabel(
			readHypervergeTransactionDocumentType(txn.rawResponseJson),
			{ country }
		)
	} catch {
		return formatGovernmentIdTypeLabel(
			readHypervergeTransactionDocumentType(txn.rawResponseJson)
		)
	}
}

async function loadGovernmentIdTypesForUsers(
	userIds: string[],
	kycLogs: HypervergeKycLogsService
): Promise<Map<string, string>> {
	const unique = [...new Set(userIds.filter(Boolean))]
	if (!unique.length) return new Map()

	const [clientRows, enpRows, successTxns] = await Promise.all([
		db
			.select({
				userId: clientProfiles.userId,
				txnId: clientProfiles.latestHypervergeTxnId,
			})
			.from(clientProfiles)
			.where(inArray(clientProfiles.userId, unique)),
		db
			.select({
				userId: enpProfiles.userId,
				txnId: enpProfiles.latestHypervergeTxnId,
			})
			.from(enpProfiles)
			.where(inArray(enpProfiles.userId, unique)),
		db
			.select({
				id: hypervergeTransactions.id,
				userId: hypervergeTransactions.userId,
				hvTransactionId: hypervergeTransactions.hvTransactionId,
				rawResponseJson: hypervergeTransactions.rawResponseJson,
			})
			.from(hypervergeTransactions)
			.where(
				and(
					inArray(hypervergeTransactions.userId, unique),
					eq(hypervergeTransactions.status, "success")
				)
			)
			.orderBy(desc(hypervergeTransactions.updatedAt)),
	])

	const profileTxnIdByUser = new Map<string, string>()
	for (const row of [...clientRows, ...enpRows]) {
		const txnId = row.txnId?.trim()
		if (txnId) profileTxnIdByUser.set(row.userId, txnId)
	}

	const onboardingTxnByUser = new Map<string, KycTxnRow>()
	for (const txn of successTxns) {
		if (onboardingTxnByUser.has(txn.userId)) continue
		if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) continue
		if (!txn.hvTransactionId?.trim()) continue
		onboardingTxnByUser.set(txn.userId, {
			...txn,
			hvTransactionId: txn.hvTransactionId,
		})
	}

	const txnById = new Map(
		successTxns
			.filter((txn): txn is typeof txn & { hvTransactionId: string } =>
				Boolean(txn.hvTransactionId?.trim())
			)
			.map(txn => [txn.id, { ...txn, hvTransactionId: txn.hvTransactionId }])
	)
	const result = new Map<string, string>()

	await Promise.all(
		unique.map(async userId => {
			const profileTxnId = profileTxnIdByUser.get(userId)
			const profileTxn = profileTxnId ? txnById.get(profileTxnId) : undefined
			const fallbackTxn = onboardingTxnByUser.get(userId)
			const txn =
				profileTxn && !isLivenessWorkflowKind(workflowKindFromTxnRaw(profileTxn.rawResponseJson))
					? profileTxn
					: fallbackTxn

			if (!txn) return

			const label = await resolveIdTypeFromTxn(kycLogs, txn)
			if (label) result.set(userId, label)
		})
	)

	return result
}

/** KYC government ID types for principals and witnesses on each registry act. */
export async function resolvePartyIdentityEvidenceForActs(
	acts: RegistryAct[],
	kycLogs: HypervergeKycLogsService
): Promise<RegistryAct[]> {
	const appointmentIds = [
		...new Set(
			acts.map(act => act.appointmentId).filter((id): id is string => Boolean(id?.trim()))
		),
	]
	if (!appointmentIds.length) {
		return acts.map(act => ({ ...act, partyIdentityEvidence: [] }))
	}

	const signerRows = await db
		.select({
			appointmentId: meetingSignatureRequests.appointmentId,
			documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
			signerUserId: meetingSignatureRequests.signerUserId,
			signerRole: meetingSignatureRequests.signerRole,
		})
		.from(meetingSignatureRequests)
		.where(
			and(
				inArray(meetingSignatureRequests.appointmentId, appointmentIds),
				inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
			)
		)

	const signerUserIds = signerRows.map(row => row.signerUserId)
	const idTypeByUser = await loadGovernmentIdTypesForUsers(signerUserIds, kycLogs)

	const nameRows = signerUserIds.length
		? await db
				.select({
					userId: users.id,
					email: users.email,
					clientFirst: clientProfiles.firstName,
					clientLast: clientProfiles.lastName,
					enpFirst: enpProfiles.firstName,
					enpLast: enpProfiles.lastName,
				})
				.from(users)
				.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
				.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
				.where(inArray(users.id, signerUserIds))
		: []

	const nameByUser = new Map<string, string>()
	for (const row of nameRows) {
		const name =
			row.clientFirst && row.clientLast
				? `${row.clientFirst} ${row.clientLast}`.trim()
				: row.enpFirst && row.enpLast
					? `${row.enpFirst} ${row.enpLast}`.trim()
					: (row.email?.split("@")[0] ?? "Signer")
		nameByUser.set(row.userId, name)
	}

	return acts.map(act => {
		if (!act.appointmentId || !act.documentFileObjectId) {
			return { ...act, partyIdentityEvidence: [] }
		}

		const signers = signerRows.filter(
			row =>
				row.appointmentId === act.appointmentId &&
				row.documentFileObjectId === act.documentFileObjectId
		)

		const partyIdentityEvidence = signers.map(row => ({
			name: nameByUser.get(row.signerUserId) ?? "Signer",
			role: row.signerRole as "principal" | "witness",
			governmentIdType: idTypeByUser.get(row.signerUserId) ?? "—",
		}))

		return { ...act, partyIdentityEvidence }
	})
}
