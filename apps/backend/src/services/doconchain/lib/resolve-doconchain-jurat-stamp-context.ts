import { Logger } from "@nestjs/common"
import { and, asc, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm"

import {
	EDST_HEADER,
	normalizeEdstAtcCode,
	normalizeEdstCount,
	resolveEdstStampsFromRow,
} from "@repo/contracts"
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
	formatGovernmentIdTypeLabel,
	governmentIdIssuingAuthority,
	isForeignPassportLabel,
	readHypervergeTransactionDocumentType,
} from "@/services/hyperverge/government-id-type-label"
import type { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	extractIdCountryFromLogs,
	extractIdCountryFromOcr,
	extractIdIssueDateFromOcr,
	extractIdNationalityFromOcr,
	extractIdNumberFromOcr,
	extractIdPlaceOfIssueFromOcr,
	extractIdTypeFromLogs,
	extractIdTypeFromOcr,
	pickOcrFieldsFromLogs,
} from "@/services/hyperverge/hyperverge-kyc-ocr"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"
import { isHypervergeTxnPermanentlySkipped } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"
import type {
	DoconchainEdstStampFields,
	DoconchainElectronicNotaryFields,
	DoconchainStampSigner,
} from "@/utils/build-doconchain-document-stamp"

import { pickBestEdstReceipt } from "./edst-receipt-pick"

const SESSION_LOCATION_AUDIT_EVENT = "session_location_verify"

const log = new Logger("DoconchainJuratStamp")

export type DoconchainJuratStampContext = {
	signers: DoconchainStampSigner[]
	electronicNotary: DoconchainElectronicNotaryFields
	edst: DoconchainEdstStampFields | null
	/** Instrument name used to pick the DocOnChain notarial certificate template. */
	documentType: string | null
	/** Notarial act (`jurat`, `acknowledgment`, …) when the ENP has classified the file. */
	notarizationType: string | null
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

/**
 * `ocr_json` = `{ modules: [{ fieldsExtracted }], mergedFields, userDetails }`;
 * merged wins over per-side fields; userDetails fills gaps (e.g. countryId).
 */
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
	if (isRecord(ocrJson.userDetails)) {
		for (const [key, value] of Object.entries(ocrJson.userDetails)) {
			if (!(key in out) || out[key] == null || out[key] === "") out[key] = value
		}
	}
	return Object.keys(out).length ? out : null
}

/** Same string as Personal information on the profile page: full middle name, not an initial. */
function formatSignerName(first: string, middle: string, last: string): string {
	return [first, middle, last].filter(Boolean).join(" ")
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
	const [apptDoc, reviewDoc, quicksign, apptEdstReceipt, reviewEdstReceipt] = await Promise.all([
		args.appointmentId
			? db
					.select({
						documentType: appointmentDocuments.documentType,
						notarizationType: appointmentDocuments.notarizationType,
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
				notarizationType: documentReviewRequestFiles.notarizationType,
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
		/** By file, not appointment: QuickSign and split REN children sign the parent's instrument. */
		db
			.select({
				transactionNo: appointmentDocuments.edstTransactionNo,
				paidAt: appointmentDocuments.edstPaidAt,
				amountCentavos: appointmentDocuments.edstAmountCentavos,
				atcCode: appointmentDocuments.edstAtcCode,
				edstStamps: appointmentDocuments.edstStamps,
			})
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.fileObjectId, args.fileObjectId),
					or(
						isNotNull(appointmentDocuments.edstTransactionNo),
						isNotNull(appointmentDocuments.edstAmountCentavos),
						isNotNull(appointmentDocuments.edstAtcCode)
					)
				)
			)
			.orderBy(desc(appointmentDocuments.edstPaidAt))
			.limit(1)
			.then(rows => rows[0]),
		/** IEN uploads have no appointment row until signing; the receipt lives on the upload file. */
		db
			.select({
				transactionNo: documentReviewRequestFiles.edstTransactionNo,
				paidAt: documentReviewRequestFiles.edstPaidAt,
				amountCentavos: documentReviewRequestFiles.edstAmountCentavos,
				atcCode: documentReviewRequestFiles.edstAtcCode,
				edstStamps: documentReviewRequestFiles.edstStamps,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.fileObjectId, args.fileObjectId),
					or(
						isNotNull(documentReviewRequestFiles.edstTransactionNo),
						isNotNull(documentReviewRequestFiles.edstAmountCentavos),
						isNotNull(documentReviewRequestFiles.edstAtcCode)
					)
				)
			)
			.orderBy(desc(documentReviewRequestFiles.edstPaidAt))
			.limit(1)
			.then(rows => rows[0]),
	])

	/**
	 * IEN QuickSign copies the PDF to a new file for signing while the BIR receipt stays on the
	 * original review upload. Follow the project link so the certificate stamp still finds it.
	 */
	const reviewViaQuicksign = quicksign
		? await db
				.select({
					documentType: documentReviewRequestFiles.documentType,
					notarizationType: documentReviewRequestFiles.notarizationType,
					edstCount: documentReviewRequestFiles.edstCount,
					transactionNo: documentReviewRequestFiles.edstTransactionNo,
					paidAt: documentReviewRequestFiles.edstPaidAt,
					amountCentavos: documentReviewRequestFiles.edstAmountCentavos,
					atcCode: documentReviewRequestFiles.edstAtcCode,
					edstStamps: documentReviewRequestFiles.edstStamps,
				})
				.from(documentReviewRequestFiles)
				.where(
					and(
						eq(documentReviewRequestFiles.quicksignProjectId, quicksign.id),
						isNull(documentReviewRequestFiles.removedAt)
					)
				)
				.orderBy(asc(documentReviewRequestFiles.sortOrder))
				.limit(1)
				.then(rows => rows[0])
		: undefined

	const reviewViaQsReceipt = reviewViaQuicksign
		? {
				transactionNo: reviewViaQuicksign.transactionNo,
				paidAt: reviewViaQuicksign.paidAt,
				amountCentavos: reviewViaQuicksign.amountCentavos,
				atcCode: reviewViaQuicksign.atcCode,
				edstStamps: reviewViaQuicksign.edstStamps,
			}
		: null

	const edstReceipt = pickBestEdstReceipt(apptEdstReceipt, reviewEdstReceipt, reviewViaQsReceipt)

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
			trimmed(reviewDoc?.documentType) ||
			trimmed(reviewViaQuicksign?.documentType) ||
			trimmed(apptDoc?.documentType) ||
			trimmed(quicksignDocType) ||
			null,
		// The session file is the act the ENP confirmed. A review row can still say jurat
		// after they change the quote, and an affidavit filename must not replace it.
		notarizationType:
			trimmed(apptDoc?.notarizationType) ||
			trimmed(reviewDoc?.notarizationType) ||
			trimmed(reviewViaQuicksign?.notarizationType) ||
			null,
		edstCount: normalizeEdstCount(
			apptDoc?.edstCount ?? reviewDoc?.edstCount ?? reviewViaQuicksign?.edstCount ?? 0
		),
		edstReceipt: edstReceipt ?? null,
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

/**
 * How many principals/witnesses the notarial certificate table should list for this
 * instrument. Used to refuse Create Project when parties exist but the stamp would
 * ship `signers: []` (pre-signed assign used to sync Viewers only and never rebuild).
 */
export async function countDoconchainCertificatePartyCandidates(args: {
	enpUserId: string
	fileObjectId: string
	appointmentId?: string | null
	pendingAffiants?: readonly DoconchainPendingAffiant[]
}): Promise<number> {
	const doc = await loadDocumentContext({
		enpUserId: args.enpUserId,
		fileObjectId: args.fileObjectId,
		appointmentId: trimmed(args.appointmentId) || null,
	})
	const candidates = await loadSignerCandidates({
		fileObjectId: args.fileObjectId,
		appointmentId: doc.appointmentId,
		quicksignProjectId: doc.quicksignProjectId,
		pendingAffiants: args.pendingAffiants ?? [],
	})
	return candidates.length
}

/**
 * Party signers on the notarial certificate table: principals and witnesses.
 * Includes an ENP when they were invited as a party signer (principal/witness).
 * The session notary (`notary` role) stays on the seal block, not this table.
 */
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
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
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
					inArray(quicksignSigners.role, ["principal", "witness"])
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

async function loadSignerIdentity(
	candidates: SignerCandidate[],
	kycLogs: HypervergeKycLogsService | undefined
): Promise<DoconchainStampSigner[]> {
	const userIds = [...new Set(candidates.map(c => c.userId).filter((id): id is string => !!id))]

	const [clientRows, enpRows, txns, accountRows] = userIds.length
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
						firstName: enpProfiles.firstName,
						middleName: enpProfiles.middleName,
						lastName: enpProfiles.lastName,
						governmentIdType: enpProfiles.governmentIdType,
						txnId: enpProfiles.latestHypervergeTxnId,
					})
					.from(enpProfiles)
					.where(inArray(enpProfiles.userId, userIds)),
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
							inArray(hypervergeTransactions.userId, userIds),
							eq(hypervergeTransactions.status, "success")
						)
					)
					.orderBy(desc(hypervergeTransactions.updatedAt)),
				db
					.select({ id: users.id, platformRole: users.platformRole })
					.from(users)
					.where(inArray(users.id, userIds)),
			])
		: [[], [], [], []]

	type KycTxn = (typeof txns)[number]
	const clientByUser = new Map(clientRows.map(row => [row.userId, row]))
	const enpByUser = new Map(enpRows.map(row => [row.userId, row]))
	const roleByUser = new Map(accountRows.map(row => [row.id, row.platformRole]))
	const idTxns = txns.filter(
		txn => !isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))
	)
	const txnById = new Map(idTxns.map(txn => [txn.id, txn]))
	/** Latest ID-verification txn per user, preferring one with persisted OCR. */
	const latestTxnByUser = new Map<string, KycTxn>()
	for (const txn of idTxns) {
		const current = latestTxnByUser.get(txn.userId)
		if (!current || (!current.ocrJson && txn.ocrJson)) latestTxnByUser.set(txn.userId, txn)
	}

	return Promise.all(
		candidates.map(async candidate => {
			const client = candidate.userId ? clientByUser.get(candidate.userId) : undefined
			const enp = candidate.userId ? enpByUser.get(candidate.userId) : undefined
			const profileTxnId = client?.txnId ?? enp?.txnId ?? null
			const txn =
				(profileTxnId ? txnById.get(profileTxnId) : undefined) ??
				(candidate.userId ? latestTxnByUser.get(candidate.userId) : undefined)

			const evidence = await resolveIdEvidence(txn, kycLogs)
			const profileIdType = trimmed(client?.governmentIdType ?? enp?.governmentIdType)
			// Prefer OCR when it shows a foreign passport — stored profiles may still say Philippine Passport.
			const validIdType =
				(evidence.idType && isForeignPassportLabel(evidence.idType)
					? evidence.idType
					: null) ||
				profileIdType ||
				evidence.idType
			const placeOfIssue =
				(evidence.ocr ? extractIdPlaceOfIssueFromOcr(evidence.ocr) : null) ??
				(isForeignPassportLabel(validIdType) && evidence.ocr
					? extractIdNationalityFromOcr(evidence.ocr)
					: null) ??
				governmentIdIssuingAuthority(validIdType)

			const clientName = client
				? formatSignerName(
						trimmed(client.firstName),
						trimmed(client.middleName),
						trimmed(client.lastName)
					)
				: ""
			const enpName = enp
				? formatSignerName(trimmed(enp.firstName), trimmed(enp.middleName), trimmed(enp.lastName))
				: ""
			// Profile page shows the ENP record for notaries and the client record for everyone else.
			const profileName =
				candidate.userId &&
				(roleByUser.get(candidate.userId) as string | undefined) === "enp" &&
				enpName
					? enpName
					: clientName

			return {
				name: profileName || titleCaseIfLower(candidate.name || candidate.email),
				email: candidate.email,
				validIdType,
				validIdNumber: evidence.ocr ? extractIdNumberFromOcr(evidence.ocr) : null,
				idDateOfIssuance: evidence.issueYmd ? new Date(`${evidence.issueYmd}T12:00:00.000Z`) : null,
				idPlaceOfIssuance: placeOfIssue,
			}
		})
	)
}

const KYC_LOGS_TIMEOUT_MS = 8_000

/**
 * Persisted `ocr_json` first; when it is missing or has no ID number, read the same
 * transaction from the HyperVerge logs API (verified accounts whose OCR was never synced).
 */
async function resolveIdEvidence(
	txn:
		| {
				hvTransactionId: string | null
				rawResponseJson: unknown
				ocrJson: unknown
		  }
		| undefined,
	kycLogs: HypervergeKycLogsService | undefined
): Promise<{
	ocr: Record<string, unknown> | null
	idType: string | null
	issueYmd: string | null
}> {
	const stored = flattenKycOcrJson(txn?.ocrJson)
	let ocr = stored
	let rawIdType = readHypervergeTransactionDocumentType(txn?.rawResponseJson)

	const hvTransactionId = trimmed(txn?.hvTransactionId)
	const needsLogs =
		!stored || !extractIdNumberFromOcr(stored) || !rawIdType || !(stored && extractIdCountryFromOcr(stored))
	if (
		needsLogs &&
		kycLogs &&
		hvTransactionId &&
		!isHypervergeTxnPermanentlySkipped(txn?.rawResponseJson)
	) {
		try {
			const logs = await Promise.race([
				kycLogs.getKycLogs(hvTransactionId),
				new Promise<never>((_, reject) =>
					setTimeout(() => reject(new Error("HyperVerge logs timeout")), KYC_LOGS_TIMEOUT_MS)
				),
			])
			const fromLogs = pickOcrFieldsFromLogs(logs)
			if (fromLogs) ocr = { ...fromLogs, ...(stored ?? {}) }
			rawIdType ??= extractIdTypeFromLogs(logs)
			if (ocr && !extractIdCountryFromOcr(ocr)) {
				const countryFromLogs = extractIdCountryFromLogs(logs)
				if (countryFromLogs) ocr = { ...ocr, countryCode: countryFromLogs }
			}
		} catch (err) {
			log.warn(
				`HyperVerge logs lookup failed for jurat signer txn=${hvTransactionId}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
	}

	if (!rawIdType && ocr) rawIdType = extractIdTypeFromOcr(ocr)
	const country = ocr ? extractIdCountryFromOcr(ocr) : null
	const idType = formatGovernmentIdTypeLabel(rawIdType, { country })

	return {
		ocr,
		idType,
		issueYmd: ocr ? extractIdIssueDateFromOcr(ocr) : null,
	}
}

function titleCaseIfLower(name: string): string {
	if (name !== name.toLowerCase() || name.includes("@")) return name
	return name.replace(/\b\p{L}/gu, ch => ch.toUpperCase())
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
 * Per-instrument data for the DocOnChain notarial certificate: party signers (principals and
 * witnesses) with competent evidence of identity, where/when the ENP notarized, and BIR eDST.
 */
export async function resolveDoconchainJuratStampContext(args: {
	enpUserId: string
	fileObjectId: string
	appointmentId?: string | null
	documentName: string
	pendingAffiants?: readonly DoconchainPendingAffiant[]
	/** Live HyperVerge fallback when a verified signer's OCR was never persisted. */
	kycLogs?: HypervergeKycLogsService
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
		doc.edstCount > 0 && !doc.edstReceipt?.paidAt
			? loadSessionPaidAt(doc.appointmentId)
			: Promise.resolve(null),
	])
	const receipt = doc.edstReceipt

	const signers = await loadSignerIdentity(candidates, args.kycLogs)

	return {
		signers,
		electronicNotary: {
			signedAt: args.signedAt ?? new Date(),
			ipLocation,
		},
		documentType: doc.documentType,
		notarizationType: doc.notarizationType,
		edst:
			doc.edstCount > 0
				? (() => {
						const stamps = resolveEdstStampsFromRow({
							edstCount: doc.edstCount,
							edstAmountCentavos: receipt?.amountCentavos ?? null,
							edstAtcCode: receipt?.atcCode ?? null,
							edstStamps: receipt?.edstStamps ?? null,
						})
						const first = stamps[0]
						return {
							header: EDST_HEADER,
							documentType: doc.documentType || trimmed(args.documentName),
							transactionNo: receipt?.transactionNo ?? null,
							paidAt: receipt?.paidAt ?? paidAt,
							stamps,
							// Compat mirrors for single-stamp templates / older callers.
							amountPhp: first?.amountPhp ?? 0,
							atcCode: first?.atcCode ?? normalizeEdstAtcCode(receipt?.atcCode) ?? "",
						}
					})()
				: null,
	}
}
