import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import type { RegistryAct } from "@repo/contracts"
import {
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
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
import { isAdminManualIdentityRaw } from "@/modules/v1/onboarding/lib/manual-identity-txn"

import { readIdNumberFromOcrJson } from "./read-id-number-from-ocr-json"

type KycTxnRow = {
	id: string
	userId: string
	/** Null only for an admin-recorded manual ID (`raw_response_json.source = admin_manual`). */
	hvTransactionId: string | null
	rawResponseJson: unknown
	ocrJson: unknown
}

/** ID type and number HyperVerge recorded for one user. Either can be missing. */
type GovernmentIdEvidence = { idType: string | null; idNumber: string | null }

async function resolveIdTypeFromTxn(
	kycLogs: HypervergeKycLogsService,
	txn: Pick<KycTxnRow, "hvTransactionId" | "rawResponseJson">
): Promise<string | null> {
	if (!txn.hvTransactionId || isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)) {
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

/** A HyperVerge transaction, or an admin-recorded manual ID (which has no HyperVerge ID). */
function isEvidenceTxn(txn: KycTxnRow): boolean {
	return Boolean(txn.hvTransactionId?.trim()) || isAdminManualIdentityRaw(txn.rawResponseJson)
}

/**
 * QUA-621: the ID type and the ID number from the same verification, per user. The number comes
 * from the stored `ocr_json` of the transaction the type came from.
 */
async function loadGovernmentIdEvidenceForUsers(
	userIds: string[],
	kycLogs: HypervergeKycLogsService
): Promise<Map<string, GovernmentIdEvidence>> {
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
				ocrJson: hypervergeTransactions.ocrJson,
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
		if (!isEvidenceTxn(txn)) continue
		onboardingTxnByUser.set(txn.userId, txn)
	}

	const txnById = new Map<string, KycTxnRow>(
		successTxns.filter(isEvidenceTxn).map(txn => [txn.id, txn])
	)
	const result = new Map<string, GovernmentIdEvidence>()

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

			const idType = await resolveIdTypeFromTxn(kycLogs, txn)
			const idNumber = readIdNumberFromOcrJson(txn.ocrJson)
			if (idType || idNumber) result.set(userId, { idType, idNumber })
		})
	)

	return result
}

type QsignEvidence = {
	name: string
	role: "principal" | "witness"
	governmentIdType: string
	governmentIdNumber: string | null
}

/**
 * QUA-614. A QSIGN act has no `meeting_signature_requests` rows to read signers from, so its
 * principals and witnesses came back with no ID type. Read them from the sealed QSIGN project's
 * signers instead: the signer's account, then the same HyperVerge verification the meeting path
 * uses, then the government ID type recorded on the profile. Used only for acts the meeting path
 * has no signers for, so DocOnChain acts resolve exactly as before.
 */
async function loadQsignIdentityEvidence(
	acts: RegistryAct[],
	kycLogs: HypervergeKycLogsService
): Promise<Map<string, QsignEvidence[]>> {
	const out = new Map<string, QsignEvidence[]>()
	const fileIds = [
		...new Set(acts.map(a => a.documentFileObjectId).filter((v): v is string => !!v)),
	]
	if (fileIds.length === 0) return out
	const enpIds = [...new Set(acts.map(a => a.enpId).filter(Boolean))]

	const projects = await db
		.select({
			id: quicksignProjects.id,
			enpUserId: quicksignProjects.enpUserId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			sealedAt: quicksignProjects.sealedAt,
		})
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.signingProvider, "qsign"),
				eq(quicksignProjects.status, "completed"),
				inArray(quicksignProjects.documentFileObjectId, fileIds),
				inArray(quicksignProjects.enpUserId, enpIds)
			)
		)
		.orderBy(desc(quicksignProjects.sealedAt))
	if (projects.length === 0) return out

	const signers = await db
		.select()
		.from(quicksignSigners)
		.where(
			and(
				inArray(
					quicksignSigners.projectId,
					projects.map(p => p.id)
				),
				inArray(quicksignSigners.role, ["principal", "witness"])
			)
		)
		.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))

	const emails = [...new Set(signers.map(s => s.email.trim().toLowerCase()).filter(Boolean))]
	const accounts = emails.length
		? await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(sql`lower(${users.email})`, emails))
		: []
	const userIdByEmail = new Map(accounts.map(a => [a.email.trim().toLowerCase(), a.id]))
	const userIds = [...userIdByEmail.values()]
	const hvEvidence = await loadGovernmentIdEvidenceForUsers(userIds, kycLogs)
	const profileTypes = new Map<string, string>()
	if (userIds.length) {
		const [clients, enps] = await Promise.all([
			db
				.select({ userId: clientProfiles.userId, type: clientProfiles.governmentIdType })
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, userIds)),
			db
				.select({ userId: enpProfiles.userId, type: enpProfiles.governmentIdType })
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
		])
		for (const row of [...enps, ...clients]) {
			const label = formatGovernmentIdTypeLabel(row.type)
			if (label) profileTypes.set(row.userId, label)
		}
	}

	for (const act of acts) {
		if (!act.documentFileObjectId) continue
		const project = projects.find(
			p => p.documentFileObjectId === act.documentFileObjectId && p.enpUserId === act.enpId
		)
		if (!project) continue
		out.set(
			act.id,
			signers
				.filter(s => s.projectId === project.id)
				.map(s => {
					const userId = userIdByEmail.get(s.email.trim().toLowerCase())
					const hv = userId ? hvEvidence.get(userId) : undefined
					return {
						name: `${s.firstName} ${s.lastName}`.trim() || "Signer",
						role: s.role === "witness" ? ("witness" as const) : ("principal" as const),
						governmentIdType:
							(userId ? (hv?.idType ?? profileTypes.get(userId)) : undefined) ?? "—",
						governmentIdNumber: hv?.idNumber ?? null,
					}
				})
		)
	}
	return out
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
	const idByUser = await loadGovernmentIdEvidenceForUsers(signerUserIds, kycLogs)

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

	const unmatched = acts.filter(
		act =>
			act.appointmentId &&
			act.documentFileObjectId &&
			!signerRows.some(
				row =>
					row.appointmentId === act.appointmentId &&
					row.documentFileObjectId === act.documentFileObjectId
			)
	)
	const qsignEvidence = unmatched.length
		? await loadQsignIdentityEvidence(unmatched, kycLogs)
		: new Map<string, QsignEvidence[]>()

	return acts.map(act => {
		if (!act.appointmentId || !act.documentFileObjectId) {
			return { ...act, partyIdentityEvidence: [] }
		}

		const signers = signerRows.filter(
			row =>
				row.appointmentId === act.appointmentId &&
				row.documentFileObjectId === act.documentFileObjectId
		)
		if (signers.length === 0 && qsignEvidence.has(act.id)) {
			return { ...act, partyIdentityEvidence: qsignEvidence.get(act.id)! }
		}

		const partyIdentityEvidence = signers.map(row => ({
			name: nameByUser.get(row.signerUserId) ?? "Signer",
			role: row.signerRole as "principal" | "witness",
			governmentIdType: idByUser.get(row.signerUserId)?.idType ?? "—",
			governmentIdNumber: idByUser.get(row.signerUserId)?.idNumber ?? null,
		}))

		return { ...act, partyIdentityEvidence }
	})
}
