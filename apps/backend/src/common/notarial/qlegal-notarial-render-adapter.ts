import { HttpException, HttpStatus, Logger, NotFoundException } from "@nestjs/common"
import { and, asc, desc, eq, inArray, isNotNull, isNull, like, or } from "drizzle-orm"

import {
	certificateInstrumentForDocumentType,
	normalizeEdstAtcCode,
	resolveEdstStampsFromRow,
	resolveNotarialBookFooterFields,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	auditEvents,
	clientProfiles,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
	hypervergeTransactions,
	ienNotarialAttestations,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	users,
} from "@repo/db/schema"
import {
	CERTIFICATE_NOT_APPLICABLE_AFFIANT,
	certificateNotaryPrefill,
	clauseKeyForRenderInput,
	EDST_STATUS_LABELS,
	edstDetailLines,
	formatCalendarDate,
	formatManilaSignedStamp,
	formatManilaSwornDate,
	manilaDate,
	NotarialRenderError,
	renderNotarialCertificate,
	type CertificateNotaryPrefill,
	type CertificatePrefill,
} from "@repo/notarial-pdf"
import type {
	Affiant,
	EdstBlock,
	EnbBlock,
	NotarialRenderAct,
	NotarialRenderInput,
	NotarialRenderMode,
} from "@repo/qsign-contracts/notarial-render"

import {
	formatGovernmentIdTypeLabel,
	governmentIdIssuingAuthority,
	readHypervergeTransactionDocumentType,
} from "@/services/hyperverge/government-id-type-label"
import type { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	extractIdIssueDateFromOcr,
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
import {
	buildCtcCertificateClause,
	CTC_INTERIM_CLAUSE_TEXT,
	ctcCertificateDate,
	type CtcCertificateContext,
} from "@/common/notarial/ctc-certificate"
import { idVerificationLabel } from "@/common/notarial/id-verification-label"
import { mapQlegalNotarizationMode } from "@/common/notarial/notarization-mode"
import { isHypervergeTxnPermanentlySkipped } from "@/modules/v1/onboarding/lib/hyperverge-txn-not-found"
import { liveNotarialRegistryId } from "@/modules/v1/qsign-document-access/lib/public-verification-record"

/**
 * The only place qlegal rows become {@link NotarialRenderInput}.
 *
 * A QuickSign project or a meeting document is read from `enp_profiles`,
 * `registry_acts`, the eDST receipt, and signer KYC. DocOnChain stamp code is
 * not on this path. Signing and sealing are FEAT-008.
 */
export const NOTARIO_PRODUCT_NAME = "Notario.PH by Qlegal"
export const NOTARIO_COMPANY_NAME = "Quanby Solutions, Inc."
/**
 * The Supreme Court-accredited Electronic Notarization Facility, spelled as the
 * accreditation reads.
 *
 * Distinct from {@link NOTARIO_COMPANY_NAME}, which is the operator. The seal
 * on a notarized instrument belongs to the facility; the company runs it under
 * a licensing agreement. The platform seal's certificate subject carries the
 * same split (`CN` the facility, `O` the operator), so the visible reason and
 * the certificate agree rather than naming two different entities.
 */
export const NOTARIO_ACCREDITED_FACILITY = "Quanby Legal"

/**
 * `NotarialRenderInput.sealImage` is required. The Rule I painter does not
 * draw it: the seal is the ENP name, the roll number, and the verification
 * URL. This 1×1 PNG only satisfies the schema and the embedder. It is not the
 * Notario.PH logo and it is not company branding on the seal.
 */
export const SCHEMA_SEAL_PLACEHOLDER = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		"base64"
	)
)

const placementLog = new Logger("QlegalCertificatePrefill")
const KYC_LOGS_TIMEOUT_MS = 8_000
const SEAL_NAME_TOO_LONG = "SEAL_NAME_TOO_LONG"
const NOTARIAL_RENDER_ERROR = "NOTARIAL_RENDER_ERROR"
const SESSION_LOCATION_AUDIT_EVENT = "session_location_verify"
/** Production-only last resort; staging and local must never print the production verify host. */
const PRODUCTION_VERIFY_ORIGIN = "https://notario.ph"
/** Local web app (Next on :3001), the same default `publicAppUrl()` uses. */
const LOCAL_VERIFY_ORIGIN = "http://localhost:3001"

export type QlegalNotarialDocumentRef =
	| { kind: "quicksign"; projectId: string }
	| { kind: "meeting"; appointmentId: string; documentFileObjectId: string }

/** The one HyperVerge call the render path makes. The live service and a prefetched copy both fit. */
export type KycLogsSource = Pick<HypervergeKycLogsService, "getKycLogs">

/** The reader surface the loaders need. Both `db` and a transaction satisfy it. */
export type ReadExecutor = Pick<typeof db, "select">

type CertificateRenderer = (input: NotarialRenderInput) => Promise<Uint8Array>

export type QlegalNotarialPrepareOptions = {
	/** Instant printed as the notarization time. A JS Date, never SQL now(). */
	notarizedAt?: Date
	/** Origin of the Notario.PH by Qlegal verify page. */
	verifyOrigin?: string
	/** Certificate renderer. The default is {@link renderNotarialCertificate}. */
	renderCertificate?: CertificateRenderer
	/**
	 * Live HyperVerge fallback when a verified signer's OCR was never persisted.
	 * Plot and seal both pass the same service. Absent, only stored `ocr_json` is read.
	 */
	kycLogs?: KycLogsSource
	/**
	 * Run every read on this executor instead of the global pool. The QSIGN seal passes its open
	 * signing transaction: it holds row locks and has uncommitted writes (the reserved registry
	 * act, the ceremony signatures) that a pool connection cannot see.
	 */
	executor?: ReadExecutor
}

type SessionMode = "remote" | "in_person" | "hybrid"

type ProfileName = {
	firstName: string
	middleName: string
	lastName: string
	suffix?: string | null
}

type EnpRow = ProfileName & {
	userId: string
	sealDisplayName: string | null
	rollNo: string | null
	npnCommissionNo: string | null
	commissionValidUntil: Date | null
	ptrNo: string | null
	ptrDate: Date | null
	ptrLocation: string | null
	ibpNo: string | null
	ibpDate: string | null
	ibpChapter: string | null
	mcleNo: string | null
	mcleDate: Date | null
	mcleStatus: "newly_admitted" | "practicing" | null
	ulasCompliance: string | null
	notaryAddress: string | null
	homeStreet: string | null
	barangay: string | null
	cityProvince: string | null
	ledgerSignatureImageData: string | null
	governmentIdType: string | null
	latestHypervergeTxnId: string | null
}

type RegistryActRow = {
	actNumber: string
	actType: string
	title: string
	pageNo: string | null
	bookNo: string | null
	entryNumber: string | null
	executedAt: Date
	appointmentId: string | null
	/** `NRID-…|NRN-…` from the Supreme Court sync. Absent until the act is synced. */
	scExternalRef?: string | null
	/** `stub` is a mock sync and is never a live registry id. */
	scEnvironment?: string | null
	/** `qlegal-file:<fileObjectId>` (plus DocOnChain markers): the document the act is for. */
	description?: string | null
	completionStatus?: string | null
}

type ReceiptRow = {
	transactionNo: string | null
	paidAt: Date | null
	amountCentavos: number | null
	atcCode: string | null
	edstCount: number
	edstStamps: { amountCentavos: number; atcCode: string }[] | null
	edstEntryNumber: string | null
	documentType: string | null
	notarizationType: string | null
}

type SignerRow = {
	userId: string | null
	email: string
	name: string
	sequence: number
}

type AccountRow = { id: string; email: string; name: string }

type IdentityProfile = ProfileName & {
	userId: string
	governmentIdType: string | null
	latestHypervergeTxnId: string | null
}

type KycTxn = {
	id: string
	userId: string
	hvTransactionId: string | null
	ocrJson: unknown
	rawResponseJson: unknown
	updatedAt: Date
}

export type QlegalNotarialRows = {
	kind: QlegalNotarialDocumentRef["kind"]
	enp: EnpRow
	email: string
	act: RegistryActRow
	receipt: ReceiptRow | null
	affiants: Affiant[]
	notarizationType: string | null
	sessionMode: SessionMode | null
	ipLocation: string | null
	notarizedAt: Date
	verifyOrigin: string
	/** RON-129: set when the document certifies a Certified True Copy. */
	ctc?: CtcCertificateContext | null
}

/** Document-type and notarial-act labels that select a certificate clause. */
export function mapQlegalActType(notarizationType: string | null | undefined): NotarialRenderAct {
	const value = (notarizationType ?? "")
		.trim()
		.toLowerCase()
		.replace(/[\s-]+/g, "_")
	if (value === "jurat") return "JURAT"
	if (value === "acknowledgment") return "ACKNOWLEDGMENT"
	if (value === "oath" || value === "oath_affirmation" || value === "affirmation") return "OATH"
	if (value === "signature_witnessing") return "SIGNATURE_WITNESSING"
	// RON-129: a Certified True Copy prints the CERTIFICATION OF TRUE COPY certificate.
	if (value === "copy_certification" || value === "certified_true_copy") return "COPY_CERTIFICATION"
	throw new NotarialRenderError(
		`Notarial act "${notarizationType ?? ""}" is not a certificate act. Use JURAT, ACKNOWLEDGMENT, OATH, SIGNATURE_WITNESSING, or COPY_CERTIFICATION.`
	)
}

export { mapQlegalNotarizationMode }

function text(value: string | null | undefined): string {
	return value?.trim() ?? ""
}

function asDate(value: Date | string | null | undefined): Date | null {
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
	if (typeof value !== "string" || !value.trim()) return null
	const parsed = new Date(value)
	return Number.isNaN(parsed.getTime()) ? null : parsed
}

function calendarDate(value: Date | null | undefined): string {
	const instant = asDate(value)
	return instant ? manilaDate(instant) : ""
}

function personName(parts: ProfileName, fallback: string): string {
	const joined = [parts.firstName, parts.middleName, parts.lastName, parts.suffix]
		.map(part => text(part))
		.filter(Boolean)
		.join(" ")
	return joined || text(fallback)
}

function sealDisplayName(enp: EnpRow): string {
	return text(enp.sealDisplayName) || personName(enp, "")
}

function businessAddress(enp: EnpRow): string {
	const explicit = text(enp.notaryAddress)
	if (explicit) return explicit
	return [enp.homeStreet, enp.barangay, enp.cityProvince]
		.map(part => text(part))
		.filter(Boolean)
		.join(", ")
}

function signatureDataUrl(value: string | null): string | null {
	const image = text(value)
	if (!image) return null
	if (image.startsWith("data:image/")) return image
	// Profile ledger rows sometimes store bare base64 (no data-URL prefix).
	return `data:image/png;base64,${image}`
}

function positiveInt(value: string | number | null | undefined): number | null {
	if (typeof value === "number") return Number.isInteger(value) && value > 0 ? value : null
	const digits = text(value).replace(/[^\d]/g, "")
	const parsed = Number.parseInt(digits, 10)
	return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function shortenGeocodedAddress(address: string): string {
	const parts = address
		.split(",")
		.map(part => part.replace(/\b\d{4}\b/g, "").trim())
		.filter(Boolean)
	return parts.slice(-3).join(", ")
}

/** An origin env value, ignoring blanks and the literal `null` some deploys write. */
function originEnv(value: string | undefined): string {
	const trimmed = text(value)
	return trimmed.toLowerCase() === "null" ? "" : trimmed
}

/**
 * Origin the certificate QR, its PDF link and the footer point at
 * (`{origin}/verify/document/{code}`), without a trailing slash.
 *
 * NOTARIOPH_APP_URL first (the brand host production already prints), then this
 * deployment's real public web origin (PUBLIC_APP_URL, then BETTER_AUTH_URL). Only
 * production may fall back to the hardcoded production host: before, an unset
 * NOTARIOPH_APP_URL on staging silently printed production links.
 */
function verifyOriginOf(explicit?: string): string {
	const chosen =
		text(explicit) ||
		originEnv(process.env.NOTARIOPH_APP_URL) ||
		originEnv(process.env.PUBLIC_APP_URL) ||
		originEnv(process.env.BETTER_AUTH_URL) ||
		(process.env.NODE_ENV === "production" ? PRODUCTION_VERIFY_ORIGIN : LOCAL_VERIFY_ORIGIN)
	return chosen.replace(/\/$/, "")
}

/** Verify-page origin for this deployment, without a trailing slash. */
export function qlegalVerifyOrigin(): string {
	return verifyOriginOf()
}

/** Notario.PH by Qlegal document verify page for one register entry. */
export function qlegalNotarialVerifyUrl(entryNumber: string, origin: string): string {
	const url = new URL("/verify/document", `${origin}/`)
	const entry = text(entryNumber)
	if (entry) url.searchParams.set("actNumber", entry)
	return url.toString()
}

function enbFromRegistryAct(act: RegistryActRow): EnbBlock {
	const executedAt = asDate(act.executedAt)
	if (!executedAt) {
		throw new NotarialRenderError(
			"The registry act has no execution date for the notarial book series."
		)
	}
	const footer = resolveNotarialBookFooterFields({
		bookNo: act.bookNo,
		pageNo: act.pageNo,
		executedAt,
		actNumber: act.actNumber,
		entryNumber: act.entryNumber,
	})
	const docNo = positiveInt(footer?.docNo ?? act.actNumber)
	const pageNo = positiveInt(footer?.pageNo ?? act.pageNo)
	const book = text(footer?.bookNo ?? act.bookNo)
	const series = text(footer?.seriesYear)
	if (!docNo || !pageNo || !book || !series) {
		throw new NotarialRenderError(
			"The registry act is missing an act number, page, book, or series for the notarial certificate."
		)
	}
	return {
		docNo,
		pageNo,
		book,
		series,
		display: `${docNo} - ${pageNo} - ${book} - ${series}`,
	}
}

/**
 * eDST block the certificate prints. `certifiedTrueCopy` (RON-234): a Certified True Copy is eDST
 * exempt and always prints eDST EXEMPT, even when its file still carries the eDST quoted while
 * RON-223 was live.
 */
function edstFromReceipt(
	receipt: ReceiptRow | null,
	documentTitle: string,
	options: { certifiedTrueCopy?: boolean } = {}
): EdstBlock {
	const docType = text(receipt?.documentType) || text(documentTitle) || null
	if (options.certifiedTrueCopy) {
		return {
			status: "EXEMPT",
			reference: null,
			amount: null,
			paidAt: null,
			dsCode: null,
			docType,
		}
	}
	const hasReceipt = Boolean(
		receipt &&
		(text(receipt.transactionNo) ||
			receipt.paidAt instanceof Date ||
			typeof receipt.amountCentavos === "number")
	)
	if (!hasReceipt && (receipt?.edstCount ?? 0) <= 0) {
		return {
			status: "EXEMPT",
			reference: null,
			amount: null,
			paidAt: null,
			dsCode: null,
			docType,
		}
	}
	if (!receipt || !hasReceipt) {
		return {
			status: "NOT_PAID",
			reference: null,
			amount: null,
			paidAt: null,
			dsCode: null,
			docType,
		}
	}
	const paidAt = asDate(receipt.paidAt)
	const stamps = resolveEdstStampsFromRow({
		edstCount: receipt.edstCount,
		edstAmountCentavos: receipt.amountCentavos,
		edstAtcCode: receipt.atcCode,
		edstStamps: receipt.edstStamps,
	}).map(stamp => ({
		amount: `PHP ${stamp.amountPhp.toFixed(2)}`,
		dsCode: stamp.atcCode,
	}))
	const first = stamps[0]
	return {
		status: "PAID",
		reference: text(receipt.transactionNo) || null,
		amount:
			typeof receipt.amountCentavos === "number"
				? `PHP ${(receipt.amountCentavos / 100).toFixed(2)}`
				: (first?.amount ?? null),
		paidAt,
		dsCode: first?.dsCode ?? normalizeEdstAtcCode(receipt.atcCode),
		docType,
		...(stamps.length > 0 ? { stamps } : {}),
	}
}

function flattenKycOcr(ocrJson: unknown): Record<string, unknown> | null {
	if (!ocrJson || typeof ocrJson !== "object" || Array.isArray(ocrJson)) return null
	const record = ocrJson as Record<string, unknown>
	const out: Record<string, unknown> = {}
	if (Array.isArray(record.modules)) {
		for (const mod of record.modules) {
			if (!mod || typeof mod !== "object" || Array.isArray(mod)) continue
			const fields = (mod as Record<string, unknown>).fieldsExtracted
			if (!fields || typeof fields !== "object" || Array.isArray(fields)) continue
			for (const [key, value] of Object.entries(fields as Record<string, unknown>)) {
				if (!(key in out)) out[key] = value
			}
		}
	}
	const merged = record.mergedFields
	if (merged && typeof merged === "object" && !Array.isArray(merged)) {
		Object.assign(out, merged)
	}
	return Object.keys(out).length > 0 ? out : null
}

/**
 * Persisted `ocr_json` first. When it is missing, has no ID number, or has no
 * ID type, read the same transaction from the HyperVerge logs API — the same
 * fallback DocOnChain's `resolveIdEvidence` uses for a verified signer whose
 * OCR was never synced. A logs failure leaves the stored fields and does not
 * throw: placement and sealing both still print.
 */
async function resolveIdEvidence(
	txn: Pick<KycTxn, "hvTransactionId" | "ocrJson" | "rawResponseJson"> | undefined,
	kycLogs: KycLogsSource | undefined
): Promise<{
	ocr: Record<string, unknown> | null
	idType: string | null
	issueYmd: string | null
}> {
	const stored = flattenKycOcr(txn?.ocrJson)
	let ocr = stored
	let idType = formatGovernmentIdTypeLabel(
		readHypervergeTransactionDocumentType(txn?.rawResponseJson)
	)
	const hvTransactionId = text(txn?.hvTransactionId)
	const needsLogs = !stored || !extractIdNumberFromOcr(stored) || !idType
	if (
		needsLogs &&
		kycLogs &&
		hvTransactionId &&
		!isHypervergeTxnPermanentlySkipped(txn?.rawResponseJson)
	) {
		let timer: ReturnType<typeof setTimeout> | undefined
		try {
			const logs = await Promise.race([
				kycLogs.getKycLogs(hvTransactionId),
				new Promise<never>((_resolve, reject) => {
					timer = setTimeout(
						() => reject(new Error("HyperVerge logs timeout")),
						KYC_LOGS_TIMEOUT_MS
					)
				}),
			])
			const fromLogs = pickOcrFieldsFromLogs(logs)
			if (fromLogs) ocr = { ...fromLogs, ...(stored ?? {}) }
			idType ??= formatGovernmentIdTypeLabel(extractIdTypeFromLogs(logs))
		} catch (error) {
			placementLog.warn(
				`HyperVerge logs lookup failed for signer txn=${hvTransactionId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		} finally {
			if (timer) clearTimeout(timer)
		}
	}
	if (!idType && ocr) idType = formatGovernmentIdTypeLabel(extractIdTypeFromOcr(ocr))
	return {
		ocr,
		idType,
		issueYmd: ocr ? extractIdIssueDateFromOcr(ocr) : null,
	}
}

async function competentEvidence(
	profile: IdentityProfile | undefined,
	txn: KycTxn | undefined,
	kycLogs: KycLogsSource | undefined
): Promise<Affiant["competentEvidence"]> {
	const evidence = await resolveIdEvidence(txn, kycLogs)
	const idType = affiantIdTypeFromEvidence(profile, txn, evidence)
	const issuedPlace =
		(evidence.ocr ? extractIdPlaceOfIssueFromOcr(evidence.ocr) : null) ||
		governmentIdIssuingAuthority(idType) ||
		""
	return {
		idType,
		idNumber: evidence.ocr ? extractIdNumberFromOcr(evidence.ocr) || "" : "",
		issuedOn: evidence.issueYmd || "",
		issuedPlace,
	}
}

/** A client profile wins as an object. An empty government-id type does not fall through to the ENP. */
export function chooseAffiantProfile<T>(client: T | undefined, enp: T | undefined): T | undefined {
	return client ?? enp
}

/**
 * The ID transaction the acknowledgment uses. Liveness and face-auth rows are
 * skipped. The profile's latest HyperVerge id wins when it is an ID transaction;
 * otherwise the newest stored OCR, then the newest remaining ID row.
 */
export function pickAffiantIdentityTxn<
	T extends { id: string; rawResponseJson: unknown; ocrJson: unknown },
>(
	profile: { latestHypervergeTxnId: string | null } | undefined,
	txns: readonly T[]
): T | undefined {
	const idTxns = txns.filter(
		txn => !isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))
	)
	const linked = profile?.latestHypervergeTxnId
		? idTxns.find(txn => txn.id === profile.latestHypervergeTxnId)
		: undefined
	if (linked) return linked
	return idTxns.find(txn => txn.ocrJson) ?? idTxns[0]
}

function pickTxn(profile: IdentityProfile | undefined, txns: KycTxn[]): KycTxn | undefined {
	return pickAffiantIdentityTxn(profile, txns)
}

/** Same ID-type string the acknowledgment prints for one chosen profile and transaction. */
export async function affiantCompetentIdType(
	profile: { governmentIdType: string | null } | undefined,
	txn: Pick<KycTxn, "hvTransactionId" | "ocrJson" | "rawResponseJson"> | undefined,
	kycLogs: KycLogsSource | undefined
): Promise<string | null> {
	const evidence = await resolveIdEvidence(txn, kycLogs)
	const idType = affiantIdTypeFromEvidence(profile, txn, evidence)
	return idType || null
}

function affiantIdTypeFromEvidence(
	profile: { governmentIdType: string | null } | undefined,
	txn: { rawResponseJson: unknown } | undefined,
	evidence: { ocr: Record<string, unknown> | null; idType: string | null }
): string {
	return (
		idVerificationLabel({
			clientGovernmentIdType: profile?.governmentIdType,
			hypervergeRaw: txn?.rawResponseJson,
			ocr: evidence.ocr,
		}) ||
		evidence.idType ||
		""
	)
}

async function affiantsFromSigners(
	signers: SignerRow[],
	accounts: AccountRow[],
	clients: IdentityProfile[],
	enps: IdentityProfile[],
	txns: KycTxn[],
	kycLogs: KycLogsSource | undefined
): Promise<Affiant[]> {
	const accountByEmail = new Map(accounts.map(row => [row.email.toLowerCase(), row]))
	const clientByUser = new Map(clients.map(row => [row.userId, row]))
	const enpByUser = new Map(enps.map(row => [row.userId, row]))
	const txnsByUser = new Map<string, KycTxn[]>()
	const ordered = [...txns].sort(
		(left, right) => right.updatedAt.getTime() - left.updatedAt.getTime()
	)
	for (const txn of ordered) {
		const list = txnsByUser.get(txn.userId) ?? []
		list.push(txn)
		txnsByUser.set(txn.userId, list)
	}

	const orderedSigners = [...signers].sort((left, right) => left.sequence - right.sequence)
	const affiants = await Promise.all(
		orderedSigners.map(async signer => {
			const account =
				(signer.userId ? accounts.find(row => row.id === signer.userId) : undefined) ??
				accountByEmail.get(signer.email.toLowerCase())
			const userId = signer.userId ?? account?.id ?? null
			const client = userId ? clientByUser.get(userId) : undefined
			const enp = userId ? enpByUser.get(userId) : undefined
			const profile = chooseAffiantProfile(client, enp)
			const fullName = profile
				? personName(profile, signer.name || account?.name || signer.email)
				: text(signer.name) || text(account?.name) || text(signer.email)
			return {
				fullName,
				competentEvidence: await competentEvidence(
					profile,
					userId ? pickTxn(profile, txnsByUser.get(userId) ?? []) : undefined,
					kycLogs
				),
			}
		})
	)
	return affiants.filter(affiant => affiant.fullName.trim().length > 0)
}

function locationFromAudit(payload: unknown): string | null {
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null
	const record = payload as { allowed?: boolean; details?: { formattedAddress?: string } }
	if (record.allowed !== true) return null
	const address = text(record.details?.formattedAddress)
	return address ? shortenGeocodedAddress(address) : null
}

const REGISTRY_FILE_MARKER = "qlegal-file:"

/** The `qlegal-file:` id an act was reserved or sealed for (the registry module's rule). */
export function registryActFileObjectId(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const part of description.split("|")) {
		const segment = part.trim()
		if (segment.startsWith(REGISTRY_FILE_MARKER)) {
			return segment.slice(REGISTRY_FILE_MARKER.length).trim() || null
		}
	}
	return null
}

/**
 * The registry act whose Doc/Page/Book/Series a document's certificate prints (BC-14).
 *
 * An appointment can carry more than one act: an IEN quote reserves the entry on
 * the review upload's file, and the QuickSign document is a different file. The
 * old rule ("the receipt's entry, else the only act on the appointment") then
 * found no act on the meeting page and left the ENB box blank, or printed the
 * orphan reservation instead of the act on the book. In order:
 *
 * 1. acts marked for this document (never void): the one on the receipt's entry,
 *    else a completed one, else the newest;
 * 2. the act on the receipt's entry number (a live one first);
 * 3. the only live act on the appointment that is not marked for another document.
 */
export function pickRegistryActForDocument(
	acts: readonly RegistryActRow[],
	args: {
		entryNumber: string | null
		appointmentId: string | null
		documentFileObjectId: string | null
	}
): RegistryActRow | null {
	const entry = text(args.entryNumber)
	const documentId = text(args.documentFileObjectId)
	const live = acts.filter(act => act.completionStatus !== "void")
	const onEntry = (act: RegistryActRow) => Boolean(entry) && text(act.entryNumber) === entry

	if (documentId) {
		const onDocument = live.filter(act => registryActFileObjectId(act.description) === documentId)
		if (onDocument.length) {
			return (
				onDocument.find(onEntry) ??
				onDocument.find(act => (act.completionStatus ?? "completed") === "completed") ??
				onDocument[0] ??
				null
			)
		}
	}

	if (entry) {
		const byEntry = live.find(onEntry) ?? acts.find(onEntry)
		if (byEntry) return byEntry
	}

	const candidates = live.filter(act => {
		if (args.appointmentId && act.appointmentId !== args.appointmentId) return false
		const marked = registryActFileObjectId(act.description)
		return !documentId || !marked || marked === documentId
	})
	return candidates.length === 1 ? (candidates[0] ?? null) : null
}

/**
 * RON-129 — Certified True Copy certificate wording.
 *
 * TODO(RON-129): TEMPORARY WORDING (see CTC_INTERIM_CLAUSE_TEXT in ctc-certificate.ts). Set this
 * to the official Certification of True Copy text once it is supplied; until then the temporary
 * wording prints. The record details are appended automatically, so do not repeat them here.
 */
export const CTC_CERTIFICATE_CLAUSE_TEXT: string | null = CTC_INTERIM_CLAUSE_TEXT

/** Pure mapping. Database rows enter {@link NotarialRenderInput} only through here. */
export function qlegalRowsToNotarialRenderInput(rows: QlegalNotarialRows): NotarialRenderInput {
	const executedAt = asDate(rows.notarizedAt)
	if (!executedAt) {
		throw new NotarialRenderError("notarizedAt must be a JavaScript Date.")
	}
	const enb = enbFromRegistryAct(rows.act)
	const entry = text(rows.act.entryNumber) || enb.display || ""
	const origin = verifyOriginOf(rows.verifyOrigin)
	const verifyUrl = qlegalNotarialVerifyUrl(entry, origin)
	const notarialRegistryId = liveNotarialRegistryId(rows.act.scExternalRef, rows.act.scEnvironment)
	const actType = mapQlegalActType(rows.notarizationType)
	// A document type with its own certificate (Contract Affecting Land) picks it here.
	const instrument = certificateInstrumentForDocumentType(rows.receipt?.documentType)
	return {
		enp: {
			fullName: sealDisplayName(rows.enp),
			rollNumber: text(rows.enp.rollNo),
			commissionNumber: text(rows.enp.npnCommissionNo),
			commissionValidUntil: calendarDate(rows.enp.commissionValidUntil),
			ptrNumber: text(rows.enp.ptrNo),
			ptrDate: calendarDate(rows.enp.ptrDate),
			ptrPlace: text(rows.enp.ptrLocation),
			ibpNumber: text(rows.enp.ibpNo),
			ibpDate: text(rows.enp.ibpDate),
			ibpChapter: text(rows.enp.ibpChapter),
			email: text(rows.email),
			businessAddress: businessAddress(rows.enp),
			mcleComplianceNumber:
				text(rows.enp.mcleNo) || (rows.enp.mcleStatus === "newly_admitted" ? "Newly Admitted" : ""),
			mcleComplianceDate: calendarDate(rows.enp.mcleDate),
			ulasCompliance: text(rows.enp.ulasCompliance) || null,
			signatureImage: signatureDataUrl(rows.enp.ledgerSignatureImageData),
		},
		enb,
		edst: edstFromReceipt(rows.receipt, rows.act.title, { certifiedTrueCopy: Boolean(rows.ctc) }),
		affiants: rows.affiants,
		actType,
		...(instrument ? { instrument } : {}),
		...(actType === "COPY_CERTIFICATION" && rows.ctc
			? {
					clauseText: {
						copyCertification: buildCtcCertificateClause(CTC_CERTIFICATE_CLAUSE_TEXT, rows.ctc),
					},
				}
			: actType === "COPY_CERTIFICATION" && CTC_CERTIFICATE_CLAUSE_TEXT
				? { clauseText: { copyCertification: CTC_CERTIFICATE_CLAUSE_TEXT } }
				: {}),
		verifyUrl,
		qrPayload: verifyUrl,
		sealImage: SCHEMA_SEAL_PLACEHOLDER,
		notarizedAt: executedAt,
		ipLocation: text(rows.ipLocation) || null,
		mode: mapQlegalNotarizationMode(rows.sessionMode),
		...(notarialRegistryId ? { notarialRegistryId } : {}),
	}
}

const enpColumns = {
	userId: enpProfiles.userId,
	sealDisplayName: enpProfiles.sealDisplayName,
	firstName: enpProfiles.firstName,
	middleName: enpProfiles.middleName,
	lastName: enpProfiles.lastName,
	suffix: enpProfiles.suffix,
	rollNo: enpProfiles.rollNo,
	npnCommissionNo: enpProfiles.npnCommissionNo,
	commissionValidUntil: enpProfiles.commissionValidUntil,
	ptrNo: enpProfiles.ptrNo,
	ptrDate: enpProfiles.ptrDate,
	ptrLocation: enpProfiles.ptrLocation,
	ibpNo: enpProfiles.ibpNo,
	ibpDate: enpProfiles.ibpDate,
	ibpChapter: enpProfiles.ibpChapter,
	mcleNo: enpProfiles.mcleNo,
	mcleDate: enpProfiles.mcleDate,
	mcleStatus: enpProfiles.mcleStatus,
	ulasCompliance: enpProfiles.ulasCompliance,
	notaryAddress: enpProfiles.notaryAddress,
	homeStreet: enpProfiles.homeStreet,
	barangay: enpProfiles.barangay,
	cityProvince: enpProfiles.cityProvince,
	ledgerSignatureImageData: enpProfiles.ledgerSignatureImageData,
	governmentIdType: enpProfiles.governmentIdType,
	latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
}

const receiptColumns = {
	transactionNo: appointmentDocuments.edstTransactionNo,
	paidAt: appointmentDocuments.edstPaidAt,
	amountCentavos: appointmentDocuments.edstAmountCentavos,
	atcCode: appointmentDocuments.edstAtcCode,
	edstCount: appointmentDocuments.edstCount,
	edstStamps: appointmentDocuments.edstStamps,
	edstEntryNumber: appointmentDocuments.edstEntryNumber,
	documentType: appointmentDocuments.documentType,
	notarizationType: appointmentDocuments.notarizationType,
}

const reviewReceiptColumns = {
	reviewRequestId: documentReviewRequestFiles.reviewRequestId,
	transactionNo: documentReviewRequestFiles.edstTransactionNo,
	paidAt: documentReviewRequestFiles.edstPaidAt,
	amountCentavos: documentReviewRequestFiles.edstAmountCentavos,
	atcCode: documentReviewRequestFiles.edstAtcCode,
	edstCount: documentReviewRequestFiles.edstCount,
	edstStamps: documentReviewRequestFiles.edstStamps,
	edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
	documentType: documentReviewRequestFiles.documentType,
	notarizationType: documentReviewRequestFiles.notarizationType,
}

async function loadAccounts(
	enpUserId: string,
	emails: string[],
	x: ReadExecutor = db
): Promise<AccountRow[]> {
	const uniqueEmails = [...new Set(emails.map(email => email.trim()).filter(Boolean))]
	return x
		.select({ id: users.id, email: users.email, name: users.name })
		.from(users)
		.where(
			uniqueEmails.length > 0
				? or(eq(users.id, enpUserId), inArray(users.email, uniqueEmails))
				: eq(users.id, enpUserId)
		)
}

async function loadIdentity(
	userIds: string[],
	x: ReadExecutor = db
): Promise<{ clients: IdentityProfile[]; enps: IdentityProfile[]; txns: KycTxn[] }> {
	if (userIds.length === 0) return { clients: [], enps: [], txns: [] }
	const [clients, enps, txns] = await Promise.all([
		x
			.select({
				userId: clientProfiles.userId,
				firstName: clientProfiles.firstName,
				middleName: clientProfiles.middleName,
				lastName: clientProfiles.lastName,
				governmentIdType: clientProfiles.governmentIdType,
				latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
			})
			.from(clientProfiles)
			.where(inArray(clientProfiles.userId, userIds)),
		x
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				middleName: enpProfiles.middleName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				governmentIdType: enpProfiles.governmentIdType,
				latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
			})
			.from(enpProfiles)
			.where(inArray(enpProfiles.userId, userIds)),
		x
			.select({
				id: hypervergeTransactions.id,
				userId: hypervergeTransactions.userId,
				hvTransactionId: hypervergeTransactions.hvTransactionId,
				ocrJson: hypervergeTransactions.ocrJson,
				rawResponseJson: hypervergeTransactions.rawResponseJson,
				updatedAt: hypervergeTransactions.updatedAt,
			})
			.from(hypervergeTransactions)
			.where(
				and(
					inArray(hypervergeTransactions.userId, userIds),
					eq(hypervergeTransactions.status, "success")
				)
			)
			.orderBy(desc(hypervergeTransactions.updatedAt)),
	])
	return {
		clients,
		enps,
		txns: txns.map(txn => ({ ...txn, updatedAt: asDate(txn.updatedAt) ?? new Date(0) })),
	}
}

async function loadIpLocation(
	enpUserId: string,
	appointmentId: string | null,
	cityProvince: string | null,
	x: ReadExecutor = db
): Promise<string | null> {
	if (appointmentId) {
		const events = await x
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
		for (const event of events) {
			const location = locationFromAudit(event.payload)
			if (location) return location
		}
	}
	const city = text(cityProvince)
	return city ? `${city}, Philippines` : null
}

async function loadRegistryAct(
	enpUserId: string,
	appointmentId: string | null,
	entryNumber: string | null,
	documentFileObjectId: string | null,
	x: ReadExecutor = db
): Promise<RegistryActRow | null> {
	const entry = text(entryNumber)
	const documentId = text(documentFileObjectId)
	// Every act that could be this document's: on its appointment, on its receipt's
	// entry, or marked for its file. `pickRegistryActForDocument` chooses among them.
	const scopes = [
		...(appointmentId ? [eq(registryActs.appointmentId, appointmentId)] : []),
		...(entry ? [eq(registryActs.entryNumber, entry)] : []),
		...(documentId
			? [like(registryActs.description, `%${REGISTRY_FILE_MARKER}${documentId}%`)]
			: []),
	]
	const acts = await x
		.select({
			actNumber: registryActs.actNumber,
			actType: registryActs.actType,
			title: registryActs.title,
			pageNo: registryActs.pageNo,
			bookNo: registryActs.bookNo,
			entryNumber: registryActs.entryNumber,
			executedAt: registryActs.executedAt,
			appointmentId: registryActs.appointmentId,
			scExternalRef: registryActs.scExternalRef,
			scEnvironment: registryActs.scEnvironment,
			description: registryActs.description,
			completionStatus: registryActs.completionStatus,
		})
		.from(registryActs)
		.where(
			scopes.length
				? and(eq(registryActs.enpUserId, enpUserId), or(...scopes))
				: eq(registryActs.enpUserId, enpUserId)
		)
		.orderBy(desc(registryActs.createdAt))
		.limit(50)
	return pickRegistryActForDocument(
		acts.map(act => ({ ...act, executedAt: asDate(act.executedAt) ?? new Date(Number.NaN) })),
		{ entryNumber: entry || null, appointmentId, documentFileObjectId: documentId || null }
	)
}

/** A review file that is a Certified True Copy (`isCtcQuicksignProject`'s rule). */
function isCtcReviewFile(file: { notarizationType: string | null }): boolean {
	return file.notarizationType === "copy_certification"
}

function isCopyCertificationAct(notarizationType: string | null | undefined): boolean {
	try {
		return mapQlegalActType(notarizationType) === "COPY_CERTIFICATION"
	} catch {
		return false
	}
}

/**
 * RON-129: the Certified True Copy a certificate certifies, or null. By its review request when the
 * QuickSign project's review file names one (RON-235: the placement preview runs before the
 * project is linked to an appointment), else by the quote appointment the CTC review links to.
 */
async function loadCtcCertificateContext(
	by: { reviewRequestId: string } | { appointmentId: string },
	certifiedAt: Date,
	x: ReadExecutor
): Promise<CtcCertificateContext | null> {
	const [row] = await x
		.select({
			referenceNo: documentReviewRequests.ctcReferenceNo,
			clientUserId: documentReviewRequests.clientUserId,
			clientName: users.name,
			clientEmail: users.email,
			originalEntryNo: registryActs.entryNumber,
			originalActNumber: registryActs.actNumber,
			originalExecutedAt: registryActs.executedAt,
		})
		.from(documentReviewRequests)
		.innerJoin(users, eq(users.id, documentReviewRequests.clientUserId))
		.leftJoin(registryActs, eq(registryActs.id, documentReviewRequests.ctcRegistryActId))
		.where(
			and(
				isNotNull(documentReviewRequests.ctcStage),
				"reviewRequestId" in by
					? eq(documentReviewRequests.id, by.reviewRequestId)
					: or(
							eq(documentReviewRequests.quoteAppointmentId, by.appointmentId),
							eq(documentReviewRequests.approvedAppointmentId, by.appointmentId)
						)
			)
		)
		.limit(1)
	if (!row?.referenceNo) return null
	return {
		originalEntryNo: text(row.originalEntryNo) || text(row.originalActNumber),
		originalNotarizedOn: row.originalExecutedAt ? ctcCertificateDate(row.originalExecutedAt) : "",
		certifiedOn: ctcCertificateDate(certifiedAt),
		referenceNo: row.referenceNo,
		requester: {
			userId: row.clientUserId,
			name: text(row.clientName),
			email: text(row.clientEmail),
		},
	}
}

function requireAct(act: RegistryActRow | null): RegistryActRow {
	if (!act || Number.isNaN(act.executedAt.getTime())) {
		throw new NotarialRenderError(
			"The notarial book entry is not on the register yet. Save the registry act before preparing the certificate."
		)
	}
	return act
}

type LooseNotarialRows = Omit<QlegalNotarialRows, "act" | "enp"> & {
	enp: EnpRow | null
	act: RegistryActRow | null
}

async function rowsFromParties(args: {
	kind: QlegalNotarialDocumentRef["kind"]
	enpUserId: string
	signers: SignerRow[]
	receipt: ReceiptRow | null
	appointmentId: string | null
	/** The document the certificate is for: picks its act among the appointment's (BC-14). */
	documentFileObjectId?: string | null
	sessionMode: SessionMode | null
	fallbackNotarizationType: string | null
	notarizedAt: Date
	verifyOrigin: string
	kycLogs?: KycLogsSource
	/** Reads run here; the seal passes its signing transaction so it sees its own writes. */
	executor?: ReadExecutor
	/**
	 * RON-235: the CTC review request this document certifies, when its review file says so. Set
	 * whether or not the QuickSign project is linked to an appointment yet.
	 */
	ctcReviewRequestId?: string | null
}): Promise<LooseNotarialRows | null> {
	const x = args.executor ?? db
	const [enpRow] = await x
		.select(enpColumns)
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, args.enpUserId))
		.limit(1)
	if (!enpRow) return null

	// RON-129: the Certified True Copy this certificate certifies (its record details).
	const ctcReviewRequestId = text(args.ctcReviewRequestId)
	const ctc =
		(ctcReviewRequestId
			? await loadCtcCertificateContext(
					{ reviewRequestId: ctcReviewRequestId },
					args.notarizedAt,
					x
				)
			: null) ??
		(args.appointmentId &&
		isCopyCertificationAct(args.receipt?.notarizationType || args.fallbackNotarizationType)
			? await loadCtcCertificateContext({ appointmentId: args.appointmentId }, args.notarizedAt, x)
			: null)
	// RON-235: a CTC is certified by the ENP alone and no principal signs it, so its signer table
	// is one "N/A" row, in the placement preview and on the seal alike.
	const certifiedTrueCopy = Boolean(ctc) || Boolean(ctcReviewRequestId)
	const signers: SignerRow[] = certifiedTrueCopy ? [] : args.signers

	const accounts = await loadAccounts(
		args.enpUserId,
		signers.map(signer => signer.email),
		x
	)
	const enpAccount = accounts.find(account => account.id === args.enpUserId)
	const signerIds = [
		...new Set(
			signers
				.map(
					signer =>
						signer.userId ??
						accounts.find(account => account.email.toLowerCase() === signer.email.toLowerCase())?.id
				)
				.filter((id): id is string => Boolean(id))
		),
	]
	const [identity, act, ipLocation] = await Promise.all([
		loadIdentity(signerIds, x),
		loadRegistryAct(
			args.enpUserId,
			args.appointmentId,
			args.receipt?.edstEntryNumber ?? null,
			args.documentFileObjectId ?? null,
			x
		),
		loadIpLocation(args.enpUserId, args.appointmentId, enpRow.cityProvince, x),
	])
	const affiants: Affiant[] = certifiedTrueCopy
		? [ctcNotApplicableAffiant()]
		: await affiantsFromSigners(
				signers,
				accounts,
				identity.clients,
				identity.enps,
				identity.txns,
				args.kycLogs
			)
	return {
		kind: args.kind,
		enp: {
			...enpRow,
			commissionValidUntil: asDate(enpRow.commissionValidUntil),
			ptrDate: asDate(enpRow.ptrDate),
			mcleDate: asDate(enpRow.mcleDate),
		},
		email: enpAccount?.email ?? "",
		act,
		receipt: args.receipt ? { ...args.receipt, paidAt: asDate(args.receipt.paidAt) } : null,
		affiants,
		notarizationType: args.receipt?.notarizationType || args.fallbackNotarizationType,
		sessionMode: args.sessionMode,
		ipLocation,
		notarizedAt: args.notarizedAt,
		verifyOrigin: args.verifyOrigin,
		ctc,
	}
}

/** RON-235: the one signer-table row of a Certified True Copy (N/A in all three columns). */
function ctcNotApplicableAffiant(): Affiant {
	return {
		fullName: CERTIFICATE_NOT_APPLICABLE_AFFIANT.fullName,
		competentEvidence: { ...CERTIFICATE_NOT_APPLICABLE_AFFIANT.competentEvidence },
	}
}

/** Seal path. A missing profile, affiant, or registry act still refuses. */
function sealRows(rows: LooseNotarialRows | null): QlegalNotarialRows {
	if (!rows?.enp) {
		throw new NotarialRenderError(
			"An ENP profile is required before the notarial certificate can be prepared."
		)
	}
	if (rows.affiants.length === 0) {
		throw new NotarialRenderError("At least one affiant is required on the notarial certificate.")
	}
	return { ...rows, enp: rows.enp, act: requireAct(rows.act) }
}

/**
 * IEN quote shells often get an `appointment_documents` row at session open
 * with only the quote amount/ATC. The ENP's saved BIR receipt (transaction no.,
 * paid-at, amount, ATC, entry no.) lives on the linked review file. A complete
 * review receipt must not be masked by that incomplete appointment row.
 */
export type QuicksignEdstReceiptSource = {
	transactionNo: string | null
	paidAt: Date | string | null
	amountCentavos: number | null
	atcCode: string | null
	edstCount: number | null
	edstStamps: { amountCentavos: number; atcCode: string }[] | null
	edstEntryNumber: string | null
	documentType: string | null
	notarizationType: string | null
}

function hasEdstReceiptIdentity(
	row: Pick<QuicksignEdstReceiptSource, "transactionNo" | "paidAt"> | null | undefined
): boolean {
	if (!row) return false
	if (typeof row.transactionNo === "string" && row.transactionNo.trim()) return true
	return row.paidAt != null && String(row.paidAt).trim() !== ""
}

function nonemptyReceiptText(value: string | null | undefined): string | null {
	const text = value?.trim()
	return text ? text : null
}

function nonemptyReceiptStamps<T>(stamps: T[] | null | undefined): T[] | null {
	return Array.isArray(stamps) && stamps.length > 0 ? stamps : null
}

export function mergeQuicksignEdstReceiptSources<T extends QuicksignEdstReceiptSource>(
	appointmentDoc: T | null | undefined,
	reviewFile: T | null | undefined
): T | null {
	if (!appointmentDoc) return reviewFile ?? null
	if (!reviewFile) return appointmentDoc

	const reviewHasReceipt = hasEdstReceiptIdentity(reviewFile)
	const appointmentHasReceipt = hasEdstReceiptIdentity(appointmentDoc)
	const preferReview = reviewHasReceipt && !appointmentHasReceipt
	const primary = preferReview ? reviewFile : appointmentDoc
	const fallback = preferReview ? appointmentDoc : reviewFile

	return {
		...appointmentDoc,
		transactionNo: nonemptyReceiptText(primary.transactionNo) ?? fallback.transactionNo,
		paidAt: primary.paidAt ?? fallback.paidAt,
		amountCentavos: primary.amountCentavos ?? fallback.amountCentavos,
		atcCode: nonemptyReceiptText(primary.atcCode) ?? fallback.atcCode,
		edstCount: primary.edstCount ?? fallback.edstCount,
		edstStamps: nonemptyReceiptStamps(primary.edstStamps) ?? fallback.edstStamps,
		edstEntryNumber: nonemptyReceiptText(primary.edstEntryNumber) ?? fallback.edstEntryNumber,
		documentType:
			nonemptyReceiptText(appointmentDoc.documentType) ?? reviewFile.documentType,
		notarizationType:
			nonemptyReceiptText(appointmentDoc.notarizationType) ?? reviewFile.notarizationType,
	}
}

async function loadQuicksign(
	projectId: string,
	notarizedAt: Date,
	verifyOrigin: string,
	kycLogs?: KycLogsSource,
	x: ReadExecutor = db
): Promise<LooseNotarialRows | null> {
	const [project] = await x
		.select({
			id: quicksignProjects.id,
			enpUserId: quicksignProjects.enpUserId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			appointmentId: quicksignProjects.appointmentId,
			signingMode: quicksignProjects.signingMode,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (!project) throw new NotFoundException("Notarial document not found.")

	const [signers, appointment, appointmentDoc, reviewFile] = await Promise.all([
		x
			.select({
				email: quicksignSigners.email,
				firstName: quicksignSigners.firstName,
				lastName: quicksignSigners.lastName,
				sequence: quicksignSigners.sequenceOrder,
				role: quicksignSigners.role,
			})
			.from(quicksignSigners)
			.where(
				and(
					eq(quicksignSigners.projectId, project.id),
					inArray(quicksignSigners.role, ["principal", "witness"])
				)
			)
			.orderBy(asc(quicksignSigners.sequenceOrder)),
		project.appointmentId
			? x
					.select({
						sessionMode: appointments.sessionMode,
						notarizationType: appointments.notarizationType,
						clientUserId: appointments.clientUserId,
					})
					.from(appointments)
					.where(eq(appointments.id, project.appointmentId))
					.limit(1)
					.then(rows => rows[0] ?? null)
			: Promise.resolve(null),
		project.appointmentId
			? x
					.select(receiptColumns)
					.from(appointmentDocuments)
					.where(
						and(
							eq(appointmentDocuments.appointmentId, project.appointmentId),
							eq(appointmentDocuments.fileObjectId, project.documentFileObjectId)
						)
					)
					.limit(1)
					.then(rows => rows[0] ?? null)
			: Promise.resolve(null),
		x
			.select(reviewReceiptColumns)
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.quicksignProjectId, project.id),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
			.orderBy(asc(documentReviewRequestFiles.sortOrder))
			.limit(1)
			.then(rows => rows[0] ?? null),
	])

	const review = reviewFile
		? await x
				.select({
					sessionMode: documentReviewRequests.sessionMode,
					notarizationType: documentReviewRequests.notarizationType,
					ctcStage: documentReviewRequests.ctcStage,
				})
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.id, reviewFile.reviewRequestId))
				.limit(1)
				.then(rows => rows[0] ?? null)
		: null

	const receiptSource = mergeQuicksignEdstReceiptSources(appointmentDoc, reviewFile)
	// RON-235: the CTC is known from the project's review file, linked to an appointment or not
	// (the same test as `isCtcQuicksignProject`, plus the review's CTC stage).
	const ctcReviewRequestId =
		reviewFile && (isCtcReviewFile(reviewFile) || review?.ctcStage)
			? reviewFile.reviewRequestId
			: null
	let affiantSigners: SignerRow[] = signers.map(signer => ({
		userId: null,
		email: signer.email,
		name: `${signer.firstName} ${signer.lastName}`.trim(),
		sequence: signer.sequence,
	}))
	// Pre-signed (attestation path): the principal attests on the meeting instead of signing in
	// QSign, so `quicksign_signers` has no principal. Read the parties from where that path keeps
	// them. A live document keeps the QSign signers above unchanged.
	if (
		project.signingMode === "pre_signed" &&
		project.appointmentId &&
		!signers.some(signer => signer.role === "principal")
	) {
		affiantSigners = mergePreSignedAffiants(
			await loadPreSignedAttestationParties(
				{
					projectId: project.id,
					appointmentId: project.appointmentId,
					documentFileObjectId: project.documentFileObjectId,
					enpUserId: project.enpUserId,
					clientUserId: appointment?.clientUserId ?? null,
				},
				x
			),
			affiantSigners
		)
	}
	return rowsFromParties({
		kind: "quicksign",
		enpUserId: project.enpUserId,
		signers: affiantSigners,
		documentFileObjectId: project.documentFileObjectId,
		receipt: receiptSource
			? {
					transactionNo: receiptSource.transactionNo,
					paidAt: receiptSource.paidAt,
					amountCentavos: receiptSource.amountCentavos,
					atcCode: receiptSource.atcCode,
					edstCount: receiptSource.edstCount,
					edstStamps: receiptSource.edstStamps ?? [],
					edstEntryNumber: receiptSource.edstEntryNumber,
					documentType: receiptSource.documentType,
					notarizationType: receiptSource.notarizationType,
				}
			: null,
		appointmentId: project.appointmentId,
		sessionMode: appointment?.sessionMode ?? review?.sessionMode ?? null,
		fallbackNotarizationType: appointment?.notarizationType ?? review?.notarizationType ?? null,
		notarizedAt,
		verifyOrigin,
		kycLogs,
		executor: x,
		ctcReviewRequestId,
	})
}

type PreSignedParty = SignerRow & { userId: string; role: "principal" | "witness" }

/**
 * The affiants of a pre-signed (attestation-path) IEN document: the principals and witnesses
 * assigned on the meeting document, anyone who recorded a party attestation on this project,
 * and the booking client when no principal is assigned (the same parties the ENP waits on
 * before sealing). Principals first, then witnesses; never the ENP.
 */
async function loadPreSignedAttestationParties(
	args: {
		projectId: string
		appointmentId: string
		documentFileObjectId: string
		enpUserId: string
		clientUserId: string | null
	},
	x: ReadExecutor
): Promise<PreSignedParty[]> {
	const [requests, attested] = await Promise.all([
		x
			.select({
				userId: meetingSignatureRequests.signerUserId,
				email: users.email,
				name: users.name,
				sequence: meetingSignatureRequests.signingOrder,
				role: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.innerJoin(users, eq(users.id, meetingSignatureRequests.signerUserId))
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentFileObjectId),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder)),
		x
			.select({
				userId: ienNotarialAttestations.userId,
				email: ienNotarialAttestations.signerEmail,
				name: ienNotarialAttestations.signerName,
				role: ienNotarialAttestations.role,
			})
			.from(ienNotarialAttestations)
			.where(
				and(
					eq(ienNotarialAttestations.quicksignProjectId, args.projectId),
					inArray(ienNotarialAttestations.role, ["principal", "witness"])
				)
			)
			.orderBy(asc(ienNotarialAttestations.confirmedAt)),
	])

	const parties: PreSignedParty[] = []
	const add = (row: {
		userId: string | null
		email: string | null
		name: string | null
		role: string | null
		sequence?: number | null
	}) => {
		const userId = row.userId?.trim()
		if (!userId || userId === args.enpUserId) return
		if (row.role !== "principal" && row.role !== "witness") return
		if (parties.some(party => party.userId === userId)) return
		parties.push({
			userId,
			email: row.email?.trim() ?? "",
			name: row.name?.trim() ?? "",
			sequence: row.sequence ?? parties.length + 1,
			role: row.role,
		})
	}
	for (const request of requests) add(request)
	for (const row of attested) add(row)

	const clientUserId = args.clientUserId?.trim()
	if (clientUserId && !parties.some(party => party.role === "principal")) {
		const [client] = await x
			.select({ id: users.id, email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, clientUserId))
			.limit(1)
		if (client && client.id !== args.enpUserId) {
			parties.unshift({
				userId: client.id,
				email: client.email,
				name: client.name,
				sequence: 0,
				role: "principal",
			})
		}
	}
	const principals = parties.filter(party => party.role === "principal")
	const witnesses = parties.filter(party => party.role === "witness")
	return [...principals, ...witnesses]
}

/** Pre-signed parties first, then any QSign witness not already among them; renumbered. */
function mergePreSignedAffiants(parties: PreSignedParty[], qsign: SignerRow[]): SignerRow[] {
	const emails = new Set(parties.map(party => party.email.toLowerCase()).filter(Boolean))
	const merged: SignerRow[] = [
		...parties.map(({ role: _role, ...party }) => party),
		...qsign.filter(signer => !emails.has(signer.email.toLowerCase())),
	]
	return merged.map((signer, index) => ({ ...signer, sequence: index + 1 }))
}

async function loadMeeting(
	appointmentId: string,
	documentFileObjectId: string,
	notarizedAt: Date,
	verifyOrigin: string,
	kycLogs?: KycLogsSource,
	x: ReadExecutor = db
): Promise<LooseNotarialRows | null> {
	const [appointment] = await x
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			clientUserId: appointments.clientUserId,
			sessionMode: appointments.sessionMode,
			notarizationType: appointments.notarizationType,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!appointment) throw new NotFoundException("Notarial document not found.")

	const [requests, appointmentDoc, linkedReviewFile] = await Promise.all([
		x
			.select({
				userId: meetingSignatureRequests.signerUserId,
				email: users.email,
				name: users.name,
				sequence: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.innerJoin(users, eq(users.id, meetingSignatureRequests.signerUserId))
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder)),
		x
			.select(receiptColumns)
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, documentFileObjectId)
				)
			)
			.limit(1)
			.then(rows => rows[0] ?? null),
		// BC-14: on IEN the QuickSign document is a different file from the review
		// upload, and the eDST receipt (entry no. included) was locked on the review
		// file. Link it through the QuickSign project, as `loadQuicksign` does.
		x
			.select(reviewReceiptColumns)
			.from(documentReviewRequestFiles)
			.innerJoin(
				quicksignProjects,
				eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
			)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentFileObjectId),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
			.orderBy(asc(documentReviewRequestFiles.sortOrder))
			.limit(1)
			.then(rows => rows[0] ?? null),
	])

	let signers: SignerRow[] = requests.map(request => ({
		userId: request.userId,
		email: request.email,
		name: request.name,
		sequence: request.sequence,
	}))
	if (signers.length === 0) {
		const [client] = await x
			.select({ id: users.id, email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, appointment.clientUserId))
			.limit(1)
		if (client) {
			signers = [{ userId: client.id, email: client.email, name: client.name, sequence: 1 }]
		}
	}

	return rowsFromParties({
		kind: "meeting",
		ctcReviewRequestId:
			linkedReviewFile && isCtcReviewFile(linkedReviewFile)
				? linkedReviewFile.reviewRequestId
				: null,
		enpUserId: appointment.enpUserId,
		signers,
		receipt: mergeQuicksignEdstReceiptSources(appointmentDoc, linkedReviewFile),
		appointmentId,
		documentFileObjectId,
		sessionMode: appointment.sessionMode,
		fallbackNotarizationType: appointment.notarizationType,
		notarizedAt,
		verifyOrigin,
		kycLogs,
		executor: x,
	})
}

async function loadLooseNotarialRows(
	ref: QlegalNotarialDocumentRef,
	options?: QlegalNotarialPrepareOptions
): Promise<LooseNotarialRows | null> {
	const notarizedAt = options?.notarizedAt ?? new Date()
	if (!(notarizedAt instanceof Date) || Number.isNaN(notarizedAt.getTime())) {
		throw new NotarialRenderError("notarizedAt must be a JavaScript Date.")
	}
	const origin = verifyOriginOf(options?.verifyOrigin)
	if (ref.kind === "quicksign") {
		return loadQuicksign(ref.projectId, notarizedAt, origin, options?.kycLogs, options?.executor)
	}
	return loadMeeting(
		ref.appointmentId,
		ref.documentFileObjectId,
		notarizedAt,
		origin,
		options?.kycLogs,
		options?.executor
	)
}

export async function loadQlegalNotarialRows(
	ref: QlegalNotarialDocumentRef,
	options?: QlegalNotarialPrepareOptions
): Promise<QlegalNotarialRows> {
	return sealRows(await loadLooseNotarialRows(ref, options))
}

/**
 * Fetch, ahead of a transaction, every HyperVerge logs lookup the render of `ref` would make, and
 * return a source that answers only from those results. `getKycLogs` reads and writes the
 * database (lookup state, snapshots), so calling the live service inside a signing transaction
 * takes a second pool connection (QUA-633). A lookup that was not prefetched, or that failed
 * here, throws; the render treats that like a logs outage and keeps the stored ID fields.
 * Best effort: a failure to load the rows prefetches nothing.
 */
export async function prefetchKycLogsForRender(
	ref: QlegalNotarialDocumentRef,
	kycLogs: KycLogsSource
): Promise<KycLogsSource> {
	const results = new Map<string, Awaited<ReturnType<KycLogsSource["getKycLogs"]>>>()
	const recorder: KycLogsSource = {
		async getKycLogs(transactionId, opts) {
			const logs = await kycLogs.getKycLogs(transactionId, opts)
			results.set(transactionId, logs)
			return logs
		},
	}
	try {
		await loadLooseNotarialRows(ref, { kycLogs: recorder })
	} catch (error) {
		placementLog.warn(
			`HyperVerge logs prefetch could not read the render rows: ${
				error instanceof Error ? error.message : String(error)
			}`
		)
	}
	return {
		async getKycLogs(transactionId) {
			const logs = results.get(transactionId)
			if (!logs) throw new Error("HyperVerge logs were not prefetched for this transaction")
			return logs
		},
	}
}

export async function notarialRenderInputFor(
	ref: QlegalNotarialDocumentRef,
	options?: QlegalNotarialPrepareOptions
): Promise<NotarialRenderInput> {
	const rows = await loadQlegalNotarialRows(ref, options)
	return qlegalRowsToNotarialRenderInput(rows)
}

function sealNameTooLong(): HttpException {
	return new HttpException(
		{
			statusCode: HttpStatus.BAD_REQUEST,
			code: SEAL_NAME_TOO_LONG,
			message: `Shorten the seal display name. It does not fit the Rule I seal on ${NOTARIO_PRODUCT_NAME}. ${NOTARIO_COMPANY_NAME} will not print a seal that clips the name.`,
		},
		HttpStatus.BAD_REQUEST
	)
}

function renderRejected(error: NotarialRenderError): HttpException {
	if (error.code === SEAL_NAME_TOO_LONG) return sealNameTooLong()
	const detail = error.message.replace(/^SEAL_NAME_TOO_LONG:\s*/i, "").trim()
	return new HttpException(
		{
			statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
			code: error.code ?? NOTARIAL_RENDER_ERROR,
			message: `${NOTARIO_PRODUCT_NAME} could not render the notarial certificate. ${detail}`,
		},
		HttpStatus.UNPROCESSABLE_ENTITY
	)
}

function isSealNameTooLong(error: unknown): error is NotarialRenderError {
	return error instanceof NotarialRenderError && error.code === SEAL_NAME_TOO_LONG
}

/**
 * Draw the certificate. `renderNotarialCertificate` refuses a seal display
 * name that does not fit, and a malformed input, before `PDFDocument.create`.
 * That refusal is 400 `SEAL_NAME_TOO_LONG`. Any other {@link NotarialRenderError}
 * (missing roll number, malformed QR payload) is 422.
 */
export async function renderQlegalNotarialCertificate(
	input: NotarialRenderInput,
	renderCertificate: CertificateRenderer = renderNotarialCertificate
): Promise<Uint8Array> {
	try {
		const bytes = await renderCertificate(input)
		return bytes
	} catch (error) {
		if (error instanceof NotarialRenderError) throw renderRejected(error)
		throw error
	}
}

/**
 * Notary block for the placement-time certificate preview.
 *
 * Prints the same commission block the sealed certificate will carry, from the
 * ENP profile as it is now. Null when there is no profile or no printable name
 * yet — the preview then leaves the notary areas blank, which is honest.
 */
export async function qlegalNotaryCertificatePrefill(
	enpUserId: string,
	mode: NotarialRenderMode = "IEN"
): Promise<CertificateNotaryPrefill | null> {
	const [enp] = await db
		.select(enpColumns)
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	if (!enp) return null
	const [account] = await db
		.select({ email: users.email, name: users.name })
		.from(users)
		.where(eq(users.id, enpUserId))
		.limit(1)
	const name = sealDisplayName(enp) || text(account?.name)
	if (!name) return null
	return certificateNotaryPrefill({
		name,
		profile: {
			rollNumber: text(enp.rollNo),
			commissionNumber: text(enp.npnCommissionNo),
			commissionValidUntil: calendarDate(enp.commissionValidUntil),
			ptrNumber: text(enp.ptrNo),
			ptrDate: calendarDate(enp.ptrDate),
			ptrPlace: text(enp.ptrLocation),
			ibpNumber: text(enp.ibpNo),
			ibpDate: text(enp.ibpDate),
			ibpChapter: text(enp.ibpChapter),
			enpEmail: text(account?.email),
			businessAddress: businessAddress(enp),
			mcleComplianceNumber:
				text(enp.mcleNo) || (enp.mcleStatus === "newly_admitted" ? "Newly Admitted" : ""),
			mcleComplianceDate: calendarDate(enp.mcleDate),
			ulasCompliance: text(enp.ulasCompliance) || null,
			defaultMode: mode,
			sealImagePath: null,
		},
	})
}

export type CertificatePlacementPrefill = {
	prefill: CertificatePrefill
	actType: NotarialRenderAct
	clause: ReturnType<typeof clauseKeyForRenderInput>
	signerCount: number
}

function signerDetail(affiant: Affiant): { name: string; identity: string; issuance: string } {
	const evidence = affiant.competentEvidence
	const idType = evidence.idType.trim()
	const idNumber = evidence.idNumber.trim()
	const issuedOn = evidence.issuedOn.trim()
	const issuedPlace = evidence.issuedPlace.trim()
	return {
		name: affiant.fullName,
		identity: idNumber ? `${idType} No. ${idNumber}` : idType,
		issuance: [issuedOn ? formatCalendarDate(issuedOn) : "", issuedPlace]
			.filter(Boolean)
			.join(" | "),
	}
}

function actTypeForPlacement(notarizationType: string | null | undefined): NotarialRenderAct {
	try {
		return mapQlegalActType(notarizationType)
	} catch (error) {
		if (error instanceof NotarialRenderError) return "JURAT"
		throw error
	}
}

/**
 * `14-008-12-2026` → `14 - 8 - 12 - 2026`: an entry locked on the eDST receipt,
 * shown the way the act will print it (BC-14).
 */
export function enbDisplayFromEntryNumber(entryNumber: string | null | undefined): string {
	const match = /^(\d+)-(\d{3})-(\d{2})-(\d{4})$/.exec(text(entryNumber))
	if (!match) return ""
	const [, docNo, pageNo, bookNo, series] = match
	return `${Number(docNo)} - ${Number(pageNo)} - ${Number(bookNo)} - ${series}`
}

function enbEntryForPlacement(act: RegistryActRow | null, receiptEntry?: string | null): string {
	if (act) {
		try {
			const display = enbFromRegistryAct(act).display
			if (display) return display
		} catch (error) {
			if (!(error instanceof NotarialRenderError)) throw error
		}
	}
	// No act on the book yet: the number reserved on the receipt is the one the seal uses.
	return enbDisplayFromEntryNumber(receiptEntry)
}

/**
 * Certificate values for the placement backdrop.
 *
 * Same affiants, eDST, ENB, date, stamp and IP location the seal prints.
 * A registry act that is not on the book yet leaves the ENB blank instead of
 * throwing — `requireAct` is the seal's refusal, and placement happens before
 * the act exists. The seal redraws the date, stamp and IP from the act.
 */
export async function certificatePrefillForPlacement(
	ref: QlegalNotarialDocumentRef,
	options?: QlegalNotarialPrepareOptions
): Promise<CertificatePlacementPrefill> {
	const now = options?.notarizedAt ?? new Date()
	const loose = await loadLooseNotarialRows(ref, { ...options, notarizedAt: now })
	const affiants = loose?.affiants ?? []
	const actType = actTypeForPlacement(loose?.notarizationType)
	const mode = mapQlegalNotarizationMode(loose?.sessionMode)
	const notary = loose?.enp ? await qlegalNotaryCertificatePrefill(loose.enp.userId, mode) : null
	const edst = edstFromReceipt(loose?.receipt ?? null, loose?.act?.title ?? "", {
		certifiedTrueCopy: Boolean(loose?.ctc),
	})
	const details = edstDetailLines({
		status: edst.status,
		amount: edst.amount,
		reference: edst.reference,
		paidAt: edst.paidAt,
		dsCode: edst.dsCode,
		docType: edst.docType,
		stamps: edst.stamps,
	})
	const location = text(loose?.ipLocation)
	const instrument = certificateInstrumentForDocumentType(loose?.receipt?.documentType)
	return {
		actType,
		// Same clause the seal resolves, so the backdrop's notary slot pins the same layout.
		clause: clauseKeyForRenderInput({ actType, ...(instrument ? { instrument } : {}) }),
		signerCount: affiants.length,
		prefill: {
			notary,
			seal: null,
			verifyBaseUrl: `${verifyOriginOf(loose?.verifyOrigin)}/verify/document`,
			signers: affiants.map(affiant => affiant.fullName),
			signerDetails: affiants.map(signerDetail),
			edstLabel: EDST_STATUS_LABELS[edst.status],
			edstReference: edst.reference ?? null,
			edstDetails: details,
			enbEntry: enbEntryForPlacement(loose?.act ?? null, loose?.receipt?.edstEntryNumber),
			swornDate: formatManilaSwornDate(now),
			signedStamp: `Digitally signed on ${formatManilaSignedStamp(now)}`,
			ipLocation: location ? `IP Geolocation: ${location}` : "IP Geolocation: Not available",
		},
	}
}

/** Load a QuickSign project or meeting document and prepare its certificate. */
export async function prepareQlegalNotarialCertificate(
	ref: QlegalNotarialDocumentRef,
	options?: QlegalNotarialPrepareOptions
): Promise<Uint8Array> {
	try {
		const input = await notarialRenderInputFor(ref, options)
		const bytes = await renderQlegalNotarialCertificate(input, options?.renderCertificate)
		return bytes
	} catch (error) {
		if (error instanceof HttpException) throw error
		if (isSealNameTooLong(error)) throw sealNameTooLong()
		if (error instanceof NotarialRenderError) throw renderRejected(error)
		throw error
	}
}
