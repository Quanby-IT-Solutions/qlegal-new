import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm"

import { EDST_ATC_CODE, EDST_HEADER, edstInclusiveFeePhp, normalizeEdstCount } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	auditEvents,
	clientProfiles,
	documentReviewRequestFiles,
	enpDocumentTypes,
	enpProfiles,
	hypervergeTransactions,
	meetingSignatureRequests,
	paymentIntents,
	quicksignProjectDocumentTypes,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import {
	extractIdIssueDateFromOcr,
	extractIdNumberFromOcr,
	extractIdPlaceOfIssueFromOcr,
} from "@/services/hyperverge/hyperverge-kyc-ocr"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import type {
	DoconchainEdstStampFields,
	DoconchainElectronicNotaryFields,
	DoconchainStampSigner,
} from "@/utils/build-doconchain-document-stamp"

const SESSION_LOCATION_AUDIT_EVENT = "session_location_verify"

export type DoconchainJuratStampContext = {
	signers: DoconchainStampSigner[]
	electronicNotary: DoconchainElectronicNotaryFields
	edst: DoconchainEdstStampFields | null
}

type SignerCandidate = {
	userId: string | null
	email: string
	name: string
}

function trimmed(value: string | null | undefined): string {
	return value?.trim() ?? ""
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** `ocr_json` = `{ modules: [{ fieldsExtracted }], mergedFields }`; merged wins over per-side fields. */
function flattenKycOcrJson(ocrJson: unknown): Record<string, unknown> | null {
	if (!isRecord(ocrJson)) return null
	const out: Record<string, unknown> = {}
	if (Array.isArray(ocrJson.modules)) {
		for (const mod of ocrJson.modules) {
			if (isRecord(mod) && isRecord(mod.fieldsExtracted)) {
				for (const [key, value] of Object.entries(mod.fieldsExtracted)) {
					if (!(key in out)) out[key] = value
				}
			}
		}
	}
	if (isRecord(ocrJson.mergedFields)) Object.assign(out, ocrJson.mergedFields)
	return Object.keys(out).length ? out : null
}

function formatSignerName(first: string, middle: string, last: string): string {
	const middleInitial = middle ? `${middle.charAt(0).toUpperCase()}.` : ""
	return [first, middleInitial, last].filter(Boolean).join(" ")
}

/** `Street, Brgy, Mandaue City, Cebu, Philippines` → `Mandaue City, Cebu, Philippines`. */
export function shortenGeocodedAddress(address: string): string {
	const parts = address
		.split(",")
		.map(part => part.replace(/\b\d{4}\b/g, "").trim())
		.filter(Boolean)
	return parts.slice(-3).join(", ")
}

async function loadDocumentContext(args: {
	enpUserId: string
	fileObjectId: string
	appointmentId: string | null
}) {
	const [apptDoc, reviewDoc, quicksign] = await Promise.all([
		args.appointmentId
			? db
					.select({
						documentType: appointmentDocuments.documentType,
						edstCount: appointmentDocuments.edstCount,
					})
					.from(appointmentDocuments)
					.where(
						and(
							eq(appointmentDocuments.appointmentId, args.appointmentId),
							eq(appointmentDocuments.fileObjectId, args.fileObjectId)
						)
					)
					.limit(1)
					.then(rows => rows[0])
			: undefined,
		db
			.select({
				documentType: documentReviewRequestFiles.documentType,
				edstCount: documentReviewRequestFiles.edstCount,
			})
			.from(documentReviewRequestFiles)
			.where(eq(documentReviewRequestFiles.fileObjectId, args.fileObjectId))
			.limit(1)
			.then(rows => rows[0]),
		db
			.select({
				id: quicksignProjects.id,
				appointmentId: quicksignProjects.appointmentId,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, args.enpUserId),
					eq(quicksignProjects.documentFileObjectId, args.fileObjectId)
				)
			)
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
			.then(rows => rows[0]),
	])

	const quicksignDocType = quicksign
		? await db
				.select({ name: enpDocumentTypes.name })
				.from(quicksignProjectDocumentTypes)
				.innerJoin(
					enpDocumentTypes,
					eq(enpDocumentTypes.id, quicksignProjectDocumentTypes.enpDocumentTypeId)
				)
				.where(eq(quicksignProjectDocumentTypes.projectId, quicksign.id))
				.limit(1)
				.then(rows => rows[0]?.name ?? null)
		: null

	return {
		quicksignProjectId: quicksign?.id ?? null,
		appointmentId: args.appointmentId ?? quicksign?.appointmentId ?? null,
		documentType:
			trimmed(apptDoc?.documentType) ||
			trimmed(reviewDoc?.documentType) ||
			trimmed(quicksignDocType) ||
			null,
		edstCount: normalizeEdstCount(apptDoc?.edstCount ?? reviewDoc?.edstCount ?? 0),
	}
}

/** Principal named in the request when signer rows are only written after Create Project. */
export type DoconchainPendingAffiant = {
	firstName: string
	lastName: string
	email: string
}

async function withUserIdsByEmail(
	rows: readonly DoconchainPendingAffiant[]
): Promise<SignerCandidate[]> {
	const emails = rows.map(row => row.email.trim().toLowerCase()).filter(Boolean)
	const userRows = emails.length
		? await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.email, emails))
		: []
	const userIdByEmail = new Map(userRows.map(row => [row.email.toLowerCase(), row.id]))
	return rows.map(row => ({
		userId: userIdByEmail.get(row.email.trim().toLowerCase()) ?? null,
		email: row.email.trim(),
		name: `${row.firstName} ${row.lastName}`.trim(),
	}))
}

/** Affiants only — witnesses and the ENP are not listed on the jurat certificate. */
async function loadSignerCandidates(args: {
	fileObjectId: string
	appointmentId: string | null
	quicksignProjectId: string | null
	pendingAffiants: readonly DoconchainPendingAffiant[]
}): Promise<SignerCandidate[]> {
	if (args.appointmentId) {
		const meetingRows = await db
			.select({ userId: users.id, email: users.email, name: users.name })
			.from(meetingSignatureRequests)
			.innerJoin(users, eq(users.id, meetingSignatureRequests.signerUserId))
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.fileObjectId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))
		if (meetingRows.length) return meetingRows
	}

	if (args.quicksignProjectId) {
		const qsRows = await db
			.select({
				email: quicksignSigners.email,
				firstName: quicksignSigners.firstName,
				lastName: quicksignSigners.lastName,
			})
			.from(quicksignSigners)
			.where(
				and(
					eq(quicksignSigners.projectId, args.quicksignProjectId),
					eq(quicksignSigners.role, "principal")
				)
			)
			.orderBy(asc(quicksignSigners.sequenceOrder))
		if (qsRows.length) return withUserIdsByEmail(qsRows)
	}

	if (args.pendingAffiants.length) return withUserIdsByEmail(args.pendingAffiants)

	if (args.appointmentId) {
		const [client] = await db
			.select({ userId: users.id, email: users.email, name: users.name })
			.from(appointments)
			.innerJoin(users, eq(users.id, appointments.clientUserId))
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		if (client) return [client]
	}

	return []
}

async function loadSignerIdentity(candidates: SignerCandidate[]): Promise<DoconchainStampSigner[]> {
	const userIds = [...new Set(candidates.map(c => c.userId).filter((id): id is string => !!id))]

	const [clientRows, enpRows, txns] = userIds.length
		? await Promise.all([
				db
					.select({
						userId: clientProfiles.userId,
						firstName: clientProfiles.firstName,
						middleName: clientProfiles.middleName,
						lastName: clientProfiles.lastName,
						governmentIdType: clientProfiles.governmentIdType,
						txnId: clientProfiles.latestHypervergeTxnId,
					})
					.from(clientProfiles)
					.where(inArray(clientProfiles.userId, userIds)),
				db
					.select({
						userId: enpProfiles.userId,
						governmentIdType: enpProfiles.governmentIdType,
						txnId: enpProfiles.latestHypervergeTxnId,
					})
					.from(enpProfiles)
					.where(inArray(enpProfiles.userId, userIds)),
				db
					.select({
						id: hypervergeTransactions.id,
						userId: hypervergeTransactions.userId,
						rawResponseJson: hypervergeTransactions.rawResponseJson,
						ocrJson: hypervergeTransactions.ocrJson,
					})
					.from(hypervergeTransactions)
					.where(
						and(
							inArray(hypervergeTransactions.userId, userIds),
							eq(hypervergeTransactions.status, "success"),
							isNotNull(hypervergeTransactions.ocrJson)
						)
					)
					.orderBy(desc(hypervergeTransactions.updatedAt)),
			])
		: [[], [], []]

	const clientByUser = new Map(clientRows.map(row => [row.userId, row]))
	const enpByUser = new Map(enpRows.map(row => [row.userId, row]))
	const txnById = new Map(txns.map(txn => [txn.id, txn]))
	const latestOcrTxnByUser = new Map<string, (typeof txns)[number]>()
	for (const txn of txns) {
		if (latestOcrTxnByUser.has(txn.userId)) continue
		if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) continue
		latestOcrTxnByUser.set(txn.userId, txn)
	}

	return candidates.map(candidate => {
		const client = candidate.userId ? clientByUser.get(candidate.userId) : undefined
		const enp = candidate.userId ? enpByUser.get(candidate.userId) : undefined
		const profileTxnId = client?.txnId ?? enp?.txnId ?? null
		const txn =
			(profileTxnId ? txnById.get(profileTxnId) : undefined) ??
			(candidate.userId ? latestOcrTxnByUser.get(candidate.userId) : undefined)
		const ocr = flattenKycOcrJson(txn?.ocrJson)
		const issueYmd = ocr ? extractIdIssueDateFromOcr(ocr) : null

		const profileName = client
			? formatSignerName(
					trimmed(client.firstName),
					trimmed(client.middleName),
					trimmed(client.lastName)
				)
			: ""

		return {
			name: profileName || candidate.name || candidate.email,
			email: candidate.email,
			validIdType: trimmed(client?.governmentIdType ?? enp?.governmentIdType) || null,
			validIdNumber: ocr ? extractIdNumberFromOcr(ocr) : null,
			idDateOfIssuance: issueYmd ? new Date(`${issueYmd}T12:00:00.000Z`) : null,
			idPlaceOfIssuance: ocr ? extractIdPlaceOfIssueFromOcr(ocr) : null,
		}
	})
}

async function loadEnpSessionLocation(
	enpUserId: string,
	appointmentId: string | null
): Promise<string | null> {
	if (appointmentId) {
		const rows = await db
			.select({ payload: auditEvents.payload })
			.from(auditEvents)
			.where(
				and(
					eq(auditEvents.eventType, SESSION_LOCATION_AUDIT_EVENT),
					eq(auditEvents.actorUserId, enpUserId),
					eq(auditEvents.targetId, appointmentId)
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
			.limit(10)
		for (const row of rows) {
			const payload = row.payload as {
				allowed?: boolean
				details?: { formattedAddress?: string }
			} | null
			const address = payload?.allowed ? trimmed(payload.details?.formattedAddress) : ""
			if (address) return shortenGeocodedAddress(address)
		}
	}

	const [profile] = await db
		.select({ cityProvince: enpProfiles.cityProvince })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	const cityProvince = trimmed(profile?.cityProvince)
	return cityProvince ? `${cityProvince}, Philippines` : null
}

async function loadSessionPaidAt(appointmentId: string | null): Promise<Date | null> {
	if (!appointmentId) return null
	const [row] = await db
		.select({ paidAt: paymentIntents.paidAt })
		.from(paymentIntents)
		.where(
			and(
				eq(paymentIntents.appointmentId, appointmentId),
				eq(paymentIntents.status, "succeeded"),
				isNotNull(paymentIntents.paidAt)
			)
		)
		.orderBy(desc(paymentIntents.paidAt))
		.limit(1)
	return row?.paidAt ?? null
}

/**
 * Per-instrument data for the DocOnChain Affidavit with Jurat certificate: affiants with
 * competent evidence of identity, where/when the ENP notarized, and attached BIR eDST.
 */
export async function resolveDoconchainJuratStampContext(args: {
	enpUserId: string
	fileObjectId: string
	appointmentId?: string | null
	documentName: string
	pendingAffiants?: readonly DoconchainPendingAffiant[]
	signedAt?: Date
}): Promise<DoconchainJuratStampContext> {
	const doc = await loadDocumentContext({
		enpUserId: args.enpUserId,
		fileObjectId: args.fileObjectId,
		appointmentId: trimmed(args.appointmentId) || null,
	})

	const [candidates, ipLocation, paidAt] = await Promise.all([
		loadSignerCandidates({
			fileObjectId: args.fileObjectId,
			appointmentId: doc.appointmentId,
			quicksignProjectId: doc.quicksignProjectId,
			pendingAffiants: args.pendingAffiants ?? [],
		}),
		loadEnpSessionLocation(args.enpUserId, doc.appointmentId),
		doc.edstCount > 0 ? loadSessionPaidAt(doc.appointmentId) : Promise.resolve(null),
	])

	const signers = await loadSignerIdentity(candidates)

	return {
		signers,
		electronicNotary: {
			signedAt: args.signedAt ?? new Date(),
			ipLocation,
		},
		edst:
			doc.edstCount > 0
				? {
						header: EDST_HEADER,
						amountPhp: edstInclusiveFeePhp(doc.edstCount),
						atcCode: EDST_ATC_CODE,
						documentType: doc.documentType || trimmed(args.documentName),
						transactionNo: null,
						paidAt,
					}
				: null,
	}
}
