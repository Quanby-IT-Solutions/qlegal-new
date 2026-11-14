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
import { extractIdTypeFromLogs } from "@/services/hyperverge/hyperverge-kyc-ocr"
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
	const fromRaw = formatGovernmentIdTypeLabel(
		readHypervergeTransactionDocumentType(txn.rawResponseJson)
	)
	if (fromRaw) return fromRaw
	if (isHypervergeTxnPermanentlySkipped(txn.rawResponseJson)) return null

	try {
		const logs = await kycLogs.getKycLogs(txn.hvTransactionId)
		return formatGovernmentIdTypeLabel(extractIdTypeFromLogs(logs))
	} catch {
		return null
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

type QsignEvidence = { name: string; role: "principal" | "witness"; governmentIdType: string }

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
	const hvTypes = await loadGovernmentIdTypesForUsers(userIds, kycLogs)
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
					return {
						name: `${s.firstName} ${s.lastName}`.trim() || "Signer",
						role: s.role === "witness" ? ("witness" as const) : ("principal" as const),
						governmentIdType:
							(userId ? (hvTypes.get(userId) ?? profileTypes.get(userId)) : undefined) ?? "—",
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
			governmentIdType: idTypeByUser.get(row.signerUserId) ?? "—",
		}))

		return { ...act, partyIdentityEvidence }
	})
}
