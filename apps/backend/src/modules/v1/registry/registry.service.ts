import {
	BadRequestException,
	ForbiddenException,
	HttpException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	inArray,
	isNotNull,
	isNull,
	like,
	lt,
	ne,
	or,
	sql,
} from "drizzle-orm"
import type { Response } from "express"

import {
	enbFacilityNameForBrand,
	ENF_ACCREDITATION_EMAIL,
	formatEnbEntryNumber,
	formatEnbEntryRequested,
	ienAttestationTextForRole,
	isNotarialPrincipalRole,
	manilaBookYearKey,
	manilaMonthBounds,
	manilaYearMonth,
	notarialBookFeePhp,
	notarialRegisterRoleLabel,
	resolveNotarialBookFooterFields,
	type AdminMonthlyBookSubmission,
	type BulkScSyncResult,
	type CreateEnbAccessRequest,
	type CreateRegistryAct,
	type CtcComplianceForm,
	type DecideEnbAccessRequest,
	type EmailMonthlyNotarialBook,
	type EmailMonthlyNotarialBookResult,
	type EnbAccessRequest,
	type EnbEntryLookupResult,
	type EnpLedgerSignature,
	type EnpMonthlyActCount,
	type EnpRegistryStats,
	type FinalizeSessionDraftInput,
	type GrantedEnbScopedEntry,
	type LookupEnbEntryForAccess,
	type ProtestProceedings,
	type RecordIncompleteAct,
	type RegistryAct,
	type SendCtcQuote,
	type SubmitMonthlyNotarialBook,
	type SubmitMonthlyNotarialBookResult,
	type SubmitVirtualEnbAccessRequest,
	type UpsertProtestProceedings,
	type ViewGrantedEnbInput,
	type ViewGrantedEnbResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	clientTokenLedger,
	documentReviewRequestFiles,
	documentReviewRequests,
	enbAccessRequests,
	enpMonthlyNotarialBookSubmissions,
	enpProfiles,
	fileObjects,
	ienNotarialAttestations,
	meetingEnbSignatureRequests,
	meetingSignatureRequests,
	paymentIntents,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	registryProtestProceedings,
	scpEnbSubmitSchedule,
	users,
	type ClientTokenLedgerEntryType,
	type RegistryActParty,
} from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import {
	DoconchainAdapterService,
	fetchDoconchainNoProjectDownload,
	isDoconchainAbsentProjectRoute,
	isDoconchainProjectCompleted,
} from "@/services/doconchain/doconchain-adapter.service"
import { DocusignEsignService } from "@/services/docusign/docusign-esign.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { isSmtpEmailConfigured } from "@/services/email/smtp-config"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { buildEnbBookPdf } from "@/services/sc-registry/enb-book-pdf.js"
import {
	ScRegistryAdapterService,
	type ScRegistryEnpCredentials,
	type ScRegistrySubmitResult,
} from "@/services/sc-registry/sc-registry-adapter.service"
import {
	getSupremeCourtAccessToken,
	isCompleteScAddress,
	scAddressFromProfile,
	scNormalizeId,
	supremeCourtEnvironment,
	supremeCourtIsConfigured,
	uploadEnbToSupremeCourt,
	type ScAddress,
} from "@/services/sc-registry/supreme-court-client.js"
import type { ScUploadOutcome } from "@/services/sc-registry/sync-notarial-act.js"
import { currentBrand } from "@/common/brand/brand-context"
import { db } from "@/common/database/database.client"
import { EnbBackupService } from "@/common/enb-backup/enb-backup.service"
import { pdfIsEncrypted } from "@/common/signing/pdf-encryption"
import { env, publicAppUrl, usesDocusignForLiveSigning } from "@/config/env.config"
import { resolveEnpQuoteVatApplied } from "@/modules/v1/appointments/lib/enp-quote-vat"
import { isSessionRecordingDocumentType } from "@/modules/v1/appointments/lib/resolve-instrument-document-type"
import { assertEnpCommissionAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { EventsService } from "@/modules/v1/events/events.service"
import { FilesService } from "@/modules/v1/files/files.service"
import { revealQsignDocumentPassword } from "@/modules/v1/qsign-document-access/lib/document-access-password"
import {
	findQsignDocumentAccessForDocuments,
	type QsignDocumentAccessRow,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { ensureReviewFileQuicksignLink } from "@/modules/v1/quicksign/lib/ensure-review-quicksign-link.js"
import { resolveQuicksignSigningModeFromReview } from "@/modules/v1/quicksign/lib/resolve-quicksign-signing-mode.js"
import { QuoteEinvoiceService } from "@/modules/v1/quote-einvoice/quote-einvoice.service"
import { attachQuotedEdstAmounts } from "@/modules/v1/registry/attach-quoted-edst"
import { TOKEN_PHP_PER_TOKEN } from "@/modules/v1/tokens/lib/token-purchase"
import {
	billerooRedeemLedgerMetadata,
	TokensService,
	type SessionQreditRedeem,
} from "@/modules/v1/tokens/tokens.service"
import type { DoconchainNotarialBookStampFields } from "@/utils/build-doconchain-document-stamp"

// lt already imported
import { buildApprovedEnpFilter } from "../appointments/lib/directory-search-filters"
import {
	completeRegistryActsForSealedQsignProject,
	documentFileObjectIdOfAct,
	SEAL_REPAIRABLE_INCOMPLETE_REASONS,
} from "./lib/complete-registry-act-on-qsign-seal"
import { allocateEnbEntries, registryFieldsFromEntryNumber } from "./lib/enb-entry-allocation"
import { loadAllocationCursor, lookupLockedEdstEntryNumber } from "./lib/enb-entry-allocation.db"
import { getEnpLedgerSignatureDto, loadEnpDigitalSignature } from "./lib/load-enp-digital-signature"
import {
	loadSealedQsignPdfBytes,
	sealedQsignPackageFileId,
} from "./lib/load-sealed-qsign-pdf"
import {
	MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES,
	monthlyBookUploadGateFromRows,
} from "./lib/monthly-book-upload-gate"
import {
	isCompletedNotarizationProject,
	isSealedQsignProject,
	MID_SESSION_INCOMPLETE_REASON,
	pickQuicksignProjectForRegistryPopulate,
	registryActNeedsMeetingPopulate,
} from "./lib/registry-act-populate-guard"
import {
	notarialBookCompletedVisibilityWhere,
	notarialBookListVisibilityWhere,
	shouldKeepNotarialBookRow,
} from "./lib/registry-act-book-visibility"
import {
	canVoidRegistryAct,
	meetingSyncCompletionPatch,
	partitionVoidRegistryActs,
	REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE,
	shouldScSyncAfterMeetingSync,
} from "./lib/registry-act-void-guard.js"
import {
	shouldRefreshRegistryExecutedAt,
	shouldSyncRegistryActsFromMeeting,
} from "./lib/registry-executed-at-refresh"
import {
	computeInitialStorageExpiresAt,
	deriveRegistryStorageValidation,
	extendStorageExpiresAt,
	isRegistryStorageExpired,
	registryStorageExpiredHttpBody,
	STORAGE_UPGRADE_TOKENS,
} from "./lib/registry-storage-validation"
import {
	AWAITING_NOTARIZATION_REASON,
	loadNotarizationDocsForAppointment,
	SESSION_ENDED_WITHOUT_NOTARIZATION_REASON,
} from "./lib/reserve-enb-on-quote-paid"
import {
	registryActHasSyncablePrincipal,
	shouldSkipScSyncForIncompleteAct,
} from "./lib/cancelled-act-parties"
import { sealedActCompletionPromotion } from "./lib/sealed-notarized-enb-act"
import { resolveNotarizationLocationsForAppointments } from "./lib/resolve-notarization-location.js"
import { resolvePartyIdentityEvidenceForActs } from "./lib/resolve-party-identity-evidence.js"
import {
	resolvePartySigningLocations,
	resolvePreSignedFacts,
	resolvePurposesOfNotarization,
} from "./lib/resolve-purpose-of-notarization.js"
import { scReuploadSweepCondition, writeScUploadOutcome } from "./lib/sc-reupload-guard"
import { isValidVoidRequestAttachment } from "./lib/void-request-attachment.js"
import {
	explicitFeePhp,
	positiveFeePhp,
	resolveRegistryFeePhp,
	resolveRegistryFeeRemarks,
} from "./resolve-registry-fee-php"
import { selectRegistryActRowForMeetingDocument } from "./select-registry-act-for-meeting-document"

const ACT_TYPES: RegistryAct["actType"][] = [
	"deed_of_sale",
	"affidavit",
	"special_power_of_attorney",
	"general_power_of_attorney",
	"acknowledgment",
	"jurat",
	"oath",
	"certification",
	"protest",
	"deposition",
	"other",
]

function isActType(v: string): v is RegistryAct["actType"] {
	return (ACT_TYPES as string[]).includes(v)
}

function scActTypeForRegistryRow(
	registryActType: string,
	meetingDocumentType: string | null | undefined
): string {
	const raw = meetingDocumentType?.trim()
	const preset = raw?.toUpperCase()
	const snake = raw?.toLowerCase().replace(/\s+/g, "_") ?? ""

	if (preset === "SIGNATURE_WITNESSING" || snake === "signature_witnessing") {
		return "signature_witnessing"
	}
	if (preset === "JURAT" || snake === "jurat") return "jurat"
	if (
		preset === "AFFIRMATION" ||
		preset === "OATH_AFFIRMATION" ||
		preset === "OATH" ||
		snake === "oath_affirmation" ||
		snake === "affirmation"
	) {
		return "oath"
	}
	if (preset === "COPY_CERTIFICATION" || snake === "copy_certification") {
		return "certification"
	}
	if (preset === "ACKNOWLEDGMENT" || snake === "acknowledgment") return "acknowledgment"
	return registryActType
}

function mapMeetingDocumentTypeToActType(
	documentType: string | null | undefined,
	projectDescription: string | null | undefined,
	projectTitle: string
): RegistryAct["actType"] {
	const raw = documentType?.trim()
	const preset = raw?.toUpperCase()
	const snake = raw?.toLowerCase().replace(/\s+/g, "_") ?? ""

	if (preset === "JURAT" || snake === "jurat") return "jurat"
	if (
		preset === "AFFIRMATION" ||
		preset === "OATH_AFFIRMATION" ||
		snake === "oath_affirmation" ||
		snake === "affirmation"
	) {
		return "oath"
	}
	if (preset === "SIGNATURE_WITNESSING" || snake === "signature_witnessing") {
		return "acknowledgment"
	}
	if (preset === "ACKNOWLEDGMENT" || snake === "acknowledgment") return "acknowledgment"
	if (preset === "COPY_CERTIFICATION" || snake === "copy_certification") {
		return "certification"
	}

	const fromDesc = projectDescription?.replace(/^Meeting\s*·\s*/i, "").trim()
	if (fromDesc) return mapNotarizationLabelToActType(fromDesc)
	if (documentType?.trim()) return mapNotarizationLabelToActType(documentType)
	return mapNotarizationLabelToActType(projectTitle)
}

function mapNotarizationLabelToActType(label: string): RegistryAct["actType"] {
	const snake = label.trim().toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
	if (isActType(snake)) return snake
	const lower = label.toLowerCase()
	if (lower.includes("deed") && lower.includes("sale")) return "deed_of_sale"
	if (lower.includes("affidavit")) return "affidavit"
	if (lower.includes("special") && lower.includes("power")) return "special_power_of_attorney"
	if (lower.includes("general") && lower.includes("power")) return "general_power_of_attorney"
	if (lower.includes("acknowledgment")) return "acknowledgment"
	if (lower.includes("jurat")) return "jurat"
	if (lower.includes("oath")) return "oath"
	if (lower.includes("certif")) return "certification"
	if (lower.includes("protest")) return "protest"
	if (lower.includes("deposition")) return "deposition"
	return "other"
}

function parsePartiesLine(line: string): { name: string; role: string }[] {
	return line
		.split(/\s*&\s+/g)
		.map(part => part.trim())
		.filter(Boolean)
		.map(chunk => {
			const m = chunk.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
			if (m?.[1] && m[2]) return { name: m[1].trim(), role: m[2].trim() }
			return { name: chunk, role: "Party" }
		})
}

function toIso(d: Date | string | null | undefined): string | null {
	if (!d) return null
	const date = d instanceof Date ? d : new Date(d)
	if (Number.isNaN(date.getTime())) return null
	return date.toISOString()
}

function executedAtToIso(d: Date | string): string {
	return toIso(d) ?? new Date().toISOString()
}

/** Live SC reference from a prior successful sync (not stub/mock). */
type ScActSyncResult = BulkScSyncResult["results"][number]

/** Fresh book entries are left to their insert-time sync before the sweep picks them up. */
const SC_AUTO_SYNC_SETTLE_MS = 2 * 60_000
/** Backoff before retrying a failed SC registration or PDF upload. */
const SC_AUTO_SYNC_RETRY_MS = 10 * 60_000
const SC_AUTO_SYNC_BATCH = 25

function hasLiveScExternalRef(ref: string | null | undefined): boolean {
	const raw = ref?.trim() ?? ""
	if (!raw || raw.startsWith("mock_sc_") || raw.startsWith("NRID-STUB-")) return false
	return raw.includes("NRID-")
}

function fileLabelFromS3Key(key: string): string {
	const base = key.split("/").pop() ?? key
	try {
		return decodeURIComponent(base)
	} catch {
		return base
	}
}

/** Reserved DocOnChain stamp row that was never filled in by meeting populate. */
function isUnresolvedDoconchainStampAct(row: typeof registryActs.$inferSelect): boolean {
	const parties = row.parties as { name?: string }[]
	const pendingOnly =
		parties.length > 0 &&
		parties.every(p => {
			const name = p.name?.trim() ?? ""
			return !name || name === "Pending"
		})
	if (!pendingOnly) return false
	const noDocument = !row.documentUrl?.trim()
	const noPositiveFee = positiveFeePhp(row.feePhp) === null
	const pendingTitle = /pending notarization/i.test(row.title ?? "")
	return noDocument && (noPositiveFee || pendingTitle)
}

/** Hide unresolved stamp shells unless the booking was cancelled or a real cancel reason was written. */
function shouldHideUnresolvedStampAct(
	row: typeof registryActs.$inferSelect,
	appointmentStatus: string | null
): boolean {
	if (!isUnresolvedDoconchainStampAct(row)) return false
	if (appointmentStatus === "cancelled") return false
	const reason = row.incompleteReason?.trim()
	if (
		row.completionStatus === "incomplete" &&
		reason &&
		reason !== MID_SESSION_INCOMPLETE_REASON &&
		reason !== AWAITING_NOTARIZATION_REASON
	) {
		return false
	}
	return true
}

function isRealNotarizedAct(row: typeof registryActs.$inferSelect): boolean {
	if (row.completionStatus !== "completed") return false
	if (isUnresolvedDoconchainStampAct(row)) return false
	const parties = row.parties as { name?: string }[]
	const hasRealParty = parties.some(p => {
		const name = p.name?.trim() ?? ""
		return name.length > 0 && name !== "Pending"
	})
	return hasRealParty || Boolean(row.documentUrl?.trim())
}

/** A reserved row whose principal was never replaced. It stays out of the notarial book. */
function manilaCalendarDate(date: Date): string {
	const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000)
	const year = shifted.getUTCFullYear()
	const month = String(shifted.getUTCMonth() + 1).padStart(2, "0")
	const day = String(shifted.getUTCDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

function formatManilaCalendarDate(day: string): string {
	const [year, month, date] = day.split("-").map(part => Number.parseInt(part, 10))
	if (!year || !month || !date) return day
	return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString("en-PH", {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	})
}

function isMissingScpSubmitScheduleTable(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error)
	return (
		message.includes("scp_enb_submit_schedule") && /does not exist|undefined table/i.test(message)
	)
}

function isPendingPrincipalBookEntry(row: { parties: unknown }): boolean {
	const parties = row.parties as { name?: string; role?: string }[]
	if (!Array.isArray(parties) || parties.length === 0) return false
	const principals = parties.filter(party => isNotarialPrincipalRole(party.role))
	const relevant = principals.length > 0 ? principals : parties
	return relevant.every(party => {
		const name = party.name?.trim() ?? ""
		return !name || name.toLowerCase() === "pending"
	})
}

function escapeEmailText(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

/** Keep the submitting account on the message even if the editable body omits it. */
function withAccountEmail(body: string, accountEmail: string): string {
	if (body.toLowerCase().includes(accountEmail.toLowerCase())) return body
	return `${body}\n\nAccount email: ${accountEmail}`
}

function monthlyBookErrorDetail(error: unknown): string {
	if (error instanceof HttpException) {
		const response = error.getResponse()
		if (typeof response === "string" && response.trim()) return response
		if (response && typeof response === "object" && "message" in response) {
			const message = (response as { message: unknown }).message
			if (typeof message === "string" && message.trim()) return message
			if (Array.isArray(message)) return message.map(String).join(" ")
		}
	}
	return error instanceof Error ? error.message : String(error)
}

function formatEnpPartyName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "Notary"
}

function registryActTypeForCancelledSession(
	notarizationType: string
): (typeof registryActs.$inferInsert)["actType"] {
	switch (notarizationType) {
		case "acknowledgment":
		case "jurat":
			return notarizationType
		case "oath_affirmation":
			return "oath"
		case "copy_certification":
			return "certification"
		default:
			return "other"
	}
}
const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"
const MEETING_DC_DEDUPE_PREFIX = "qlegal-dc:"
const MEETING_DC_CODE_PREFIX = "qlegal-dc-code:"
const MEETING_SIGNING_MODE_PREFIX = "qlegal-mode:"

function registryActDescription(
	doconchainProjectUuid: string,
	fileObjectId: string,
	doconchainDocumentCode?: string | null,
	signingMode?: "live" | "pre_signed" | null
): string {
	const parts = [
		`${MEETING_DC_DEDUPE_PREFIX}${doconchainProjectUuid.trim()}`,
		`${MEETING_FILE_DEDUPE_PREFIX}${fileObjectId}`,
	]
	const code = doconchainDocumentCode?.trim()
	if (code) parts.push(`${MEETING_DC_CODE_PREFIX}${code}`)
	if (signingMode === "pre_signed" || signingMode === "live") {
		parts.push(`${MEETING_SIGNING_MODE_PREFIX}${signingMode}`)
	}
	return parts.join("|")
}

function parseRegistryActDescription(description: string | null | undefined): {
	documentFileObjectId: string | null
	doconchainProjectUuid: string | null
	doconchainDocumentCode: string | null
	signingMode: "live" | "pre_signed" | null
} {
	if (!description?.trim()) {
		return {
			documentFileObjectId: null,
			doconchainProjectUuid: null,
			doconchainDocumentCode: null,
			signingMode: null,
		}
	}
	let documentFileObjectId: string | null = null
	let doconchainProjectUuid: string | null = null
	let doconchainDocumentCode: string | null = null
	let signingMode: "live" | "pre_signed" | null = null

	const segments = description.includes("|") ? description.split("|") : [description]
	for (const part of segments) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_FILE_DEDUPE_PREFIX)) {
			documentFileObjectId = segment.slice(MEETING_FILE_DEDUPE_PREFIX.length).trim() || null
		}
		if (segment.startsWith(MEETING_DC_CODE_PREFIX)) {
			doconchainDocumentCode = segment.slice(MEETING_DC_CODE_PREFIX.length).trim() || null
		} else if (segment.startsWith(MEETING_DC_DEDUPE_PREFIX)) {
			doconchainProjectUuid = segment.slice(MEETING_DC_DEDUPE_PREFIX.length).trim() || null
		} else if (segment.startsWith(MEETING_SIGNING_MODE_PREFIX)) {
			const mode = segment.slice(MEETING_SIGNING_MODE_PREFIX.length).trim()
			if (mode === "pre_signed" || mode === "live") signingMode = mode
		}
	}

	return { documentFileObjectId, doconchainProjectUuid, doconchainDocumentCode, signingMode }
}

function mergeDocumentCodeIntoDescription(
	description: string | null | undefined,
	documentCode: string
): string {
	const parsed = parseRegistryActDescription(description)
	const code = documentCode.trim()
	if (!code) return description?.trim() ?? ""
	if (parsed.doconchainProjectUuid && parsed.documentFileObjectId) {
		return registryActDescription(
			parsed.doconchainProjectUuid,
			parsed.documentFileObjectId,
			code,
			parsed.signingMode
		)
	}
	if (parsed.doconchainProjectUuid) {
		return `${MEETING_DC_DEDUPE_PREFIX}${parsed.doconchainProjectUuid}|${MEETING_DC_CODE_PREFIX}${code}`
	}
	if (description?.includes(MEETING_DC_CODE_PREFIX)) {
		return description
			.split("|")
			.map(part =>
				part.trim().startsWith(MEETING_DC_CODE_PREFIX) ? `${MEETING_DC_CODE_PREFIX}${code}` : part
			)
			.join("|")
	}
	const base = description?.trim()
	return base ? `${base}|${MEETING_DC_CODE_PREFIX}${code}` : `${MEETING_DC_CODE_PREFIX}${code}`
}

/**
 * RON-124: Certified True Copy requests made on the earlier ENB-access flow stay read-only. New
 * requests are made, decided, quoted and certified on the request itself.
 */
export const LEGACY_CTC_READ_ONLY_MESSAGE =
	"This earlier certified true copy request is read-only. The principal can submit a new request from Notarized documents."

function entryNumberForRow(row: typeof registryActs.$inferSelect): string {
	return formatEnbEntryNumber({
		actNumber: row.actNumber,
		pageNo: row.pageNo,
		executedAt: row.executedAt,
	})
}

function entryNumberForActFields(row: {
	entryNumber: string | null
	actNumber: string
	pageNo: string | null
	executedAt: Date
}): string {
	return formatEnbEntryNumber({
		actNumber: row.actNumber,
		pageNo: row.pageNo,
		executedAt: row.executedAt,
	})
}

/**
 * The place on the linked appointment (`appointments.location`). Every act the service returns
 * carries it, so the detail, book PDF, print view and CSV resolve the same location (QUA-622).
 */
function withAppointmentPlace(act: RegistryAct, place: string | null | undefined): RegistryAct {
	return { ...act, appointmentLocation: place?.trim() || null }
}

function rowToAct(
	row: typeof registryActs.$inferSelect,
	sessionMode: "remote" | "in_person" | "hybrid" | null = null,
	appointmentPurpose: string | null = null,
	now = new Date()
): RegistryAct {
	const parties = (row.parties ?? []).map(party => ({
		name: party.name,
		role: party.role,
		address: party.address ?? null,
	}))
	const { documentFileObjectId, doconchainProjectUuid, doconchainDocumentCode, signingMode } =
		parseRegistryActDescription(row.description)
	const storage = deriveRegistryStorageValidation(row.storageExpiresAt, now)
	// Live NRID means the Supreme Court already has the registry row. Never surface that as Failed
	// just because SoftCopy PDF upload is missing (normal for incomplete ENB slots).
	const liveScRef = hasLiveScExternalRef(row.scExternalRef)
	const scStatus =
		liveScRef && (row.scStatus === "sync_failed" || row.scStatus === "draft")
			? "synced"
			: row.scStatus
	const completionStatus = row.completionStatus ?? "completed"
	// Older web builds disabled SC Sync whenever `documentUrl` was empty. Incomplete ENB slots
	// never have a notarized PDF — expose a non-empty sentinel so Retry stays clickable until
	// those clients pick up the incomplete-aware Sync button.
	const documentUrl =
		row.documentUrl?.trim() ||
		(completionStatus === "incomplete" ? "incomplete-enb-no-notarized-pdf" : null)

	return {
		id: row.id,
		enpId: row.enpUserId,
		actNumber: row.actNumber,
		entryNumber: entryNumberForRow(row),
		completionStatus,
		incompleteReason: row.incompleteReason ?? null,
		incompleteCircumstances: row.incompleteCircumstances ?? null,
		voidRequestReason: row.voidRequestReason ?? null,
		voidRequestedAt: toIso(row.voidRequestedAt),
		voidRequestedByUserId: row.voidRequestedByUserId ?? null,
		voidRequestAttachmentFileId: row.voidRequestAttachmentFileId ?? null,
		voidReason: row.voidReason ?? null,
		actType: row.actType,
		title: row.title,
		parties,
		executedAt: executedAtToIso(row.executedAt),
		documentUrl,
		documentFileObjectId,
		doconchainProjectUuid,
		doconchainDocumentCode,
		documentPassword: null,
		scStatus,
		scSubmittedAt: toIso(row.scSubmittedAt),
		scSyncedAt: toIso(row.scSyncedAt),
		scRejectionReason: liveScRef ? null : (row.scRejectionReason ?? null),
		scExternalRef: row.scExternalRef ?? null,
		scEnvironment: row.scEnvironment ?? null,
		appointmentId: row.appointmentId ?? null,
		appointmentStatus: null,
		appointmentCancelReason: null,
		appointmentPurpose: appointmentPurpose?.trim() || null,
		purposeOfNotarization: null,
		sessionMode,
		signingMode,
		bookNo: row.bookNo ?? null,
		pageNo: row.pageNo ?? null,
		feePhp: row.feePhp ?? null,
		feeRemarks: row.feeRemarks?.trim() || null,
		notarizationLocation: null,
		partySigningLocations: [],
		preSignedFacts: [],
		principalEnbSignatures: [],
		ienNotarialAttestations: [],
		partyIdentityEvidence: [],
		enbAccessRequests: [],
		storageExpiresAt: storage.storageExpiresAt,
		storageStatus: storage.status,
		storageDaysRemaining: storage.daysRemaining,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}
}

export function buildLastSixMonthsActCounts(
	now: Date,
	rows: { monthStart: Date; count: number }[]
): EnpMonthlyActCount[] {
	const byKey = new Map<string, number>()
	for (const row of rows) {
		const d = new Date(row.monthStart)
		const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
		byKey.set(key, Number(row.count))
	}

	const result: EnpMonthlyActCount[] = []
	for (let i = 5; i >= 0; i--) {
		const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
		const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
		const label = new Intl.DateTimeFormat("en-US", { month: "short" }).format(d)
		result.push({ monthKey, label, count: byKey.get(monthKey) ?? 0 })
	}
	return result
}

@Injectable()
export class RegistryService {
	private readonly log = new Logger(RegistryService.name)
	/** Avoid vault GET storms when QuickSign polls call ensureNotarizedDocumentUrlForDocument. */
	private readonly notarizedUrlBackfillAt = new Map<string, number>()
	private readonly notarizedUrlBackfillThrottleMs = 60_000
	private readonly scSyncInFlight = new Map<string, Promise<ScActSyncResult>>()

	constructor(
		private readonly scRegistry: ScRegistryAdapterService,
		private readonly dc: DoconchainAdapterService,
		private readonly docusign: DocusignEsignService,
		private readonly files: FilesService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly enbBackup: EnbBackupService,
		private readonly hypervergeKycLogs: HypervergeKycLogsService,
		private readonly events: EventsService,
		private readonly quoteEinvoice: QuoteEinvoiceService,
		private readonly tokens: TokensService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	private scheduleEnbBackup(actId: string): void {
		this.enbBackup.scheduleSyncActById(actId)
	}

	async userHasEnpProfile(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		return Boolean(row)
	}

	/** Local signer roles for registry parties (principal / witness / notary). */
	private async loadMeetingSignatureRows(appointmentId: string, documentFileObjectId: string) {
		return db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				signedAt: meetingSignatureRequests.signedAt,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))
	}

	private resolveExecutedAt(
		project: typeof quicksignProjects.$inferSelect,
		signers: (typeof quicksignSigners.$inferSelect)[],
		meetingRows: { signedAt: Date | null; status: string }[],
		meetingEndedAt?: Date
	): Date {
		let best: Date | null = project.completedAt ?? null
		for (const r of meetingRows) {
			if (r.status !== "signed" || !r.signedAt) continue
			if (!best || r.signedAt > best) best = r.signedAt
		}
		for (const s of signers) {
			if (!s.signedAt) continue
			if (!best || s.signedAt > best) best = s.signedAt
		}
		const allMeetingSigned = meetingRows.length > 0 && meetingRows.every(r => r.status === "signed")
		if (allMeetingSigned && meetingEndedAt) {
			if (!best || meetingEndedAt > best) best = meetingEndedAt
		}
		return best ?? meetingEndedAt ?? new Date()
	}

	private async resolveProjectSigningModeForRegistry(
		project: typeof quicksignProjects.$inferSelect
	): Promise<typeof quicksignProjects.$inferSelect> {
		await ensureReviewFileQuicksignLink(project.id)

		const [reviewRow] = await db
			.select({
				fileSigningMode: documentReviewRequestFiles.signingMode,
				fileNotarizationType: documentReviewRequestFiles.notarizationType,
				reviewSigningMode: documentReviewRequests.signingMode,
				notarizationType: documentReviewRequests.notarizationType,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, project.id))
			.limit(1)

		if (!reviewRow) return project

		const effectiveMode = resolveQuicksignSigningModeFromReview(
			reviewRow.fileSigningMode ?? reviewRow.reviewSigningMode,
			reviewRow.fileNotarizationType ?? reviewRow.notarizationType ?? "acknowledgment"
		)

		if (effectiveMode === project.signingMode) return project

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({ signingMode: effectiveMode, updatedAt: now })
			.where(eq(quicksignProjects.id, project.id))

		return { ...project, signingMode: effectiveMode }
	}

	private async shouldDeferRegistryForReviewQueue(args: {
		enpUserId: string
		projectId: string
	}): Promise<boolean> {
		const [ctx] = await db
			.select({
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
				sortOrder: documentReviewRequestFiles.sortOrder,
			})
			.from(documentReviewRequestFiles)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, args.projectId))
			.limit(1)

		if (!ctx || ctx.sortOrder <= 0) return false

		const priorFiles = await db
			.select({
				quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
			})
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, ctx.reviewRequestId),
					lt(documentReviewRequestFiles.sortOrder, ctx.sortOrder),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)

		for (const prior of priorFiles) {
			if (!prior.quicksignProjectId) {
				this.log.debug(
					`Registry populate deferred: review queue position ${ctx.sortOrder + 1} waiting for earlier document(s)`
				)
				return true
			}
			const [qs] = await db
				.select({ documentFileObjectId: quicksignProjects.documentFileObjectId })
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, prior.quicksignProjectId))
				.limit(1)
			const qsFileId = qs?.documentFileObjectId?.trim()
			if (!qsFileId) {
				this.log.debug(
					`Registry populate deferred: review queue position ${ctx.sortOrder + 1} waiting for earlier document(s)`
				)
				return true
			}
			const marker = `${MEETING_FILE_DEDUPE_PREFIX}${qsFileId}`
			const [act] = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(
					and(
						eq(registryActs.enpUserId, args.enpUserId),
						like(registryActs.description, `%${marker}%`)
					)
				)
				.limit(1)
			if (!act) {
				this.log.debug(
					`Registry populate deferred: review queue position ${ctx.sortOrder + 1} waiting for earlier document(s)`
				)
				return true
			}
		}
		return false
	}

	private async resolveRegistryExecutedAtForProject(args: {
		projectId: string
		project: typeof quicksignProjects.$inferSelect
		signers: (typeof quicksignSigners.$inferSelect)[]
		meetingRows: { signedAt: Date | null; status: string }[]
		meetingEndedAt: Date
	}): Promise<Date> {
		const sealAt = this.resolveExecutedAt(
			args.project,
			args.signers,
			args.meetingRows,
			args.meetingEndedAt
		)

		const [reviewCtx] = await db
			.select({
				sortOrder: documentReviewRequestFiles.sortOrder,
			})
			.from(documentReviewRequestFiles)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, args.projectId))
			.limit(1)

		if (!reviewCtx) return sealAt

		// Keep multi-document order stable without backdating to review create/update time.
		return new Date(sealAt.getTime() + Math.max(0, reviewCtx.sortOrder) * 1000)
	}

	private async syncMeetingSignaturesFromDoconchainForRegistry(
		appointmentId: string,
		documentFileId: string,
		projectUuid: string,
		dcToken: string
	): Promise<void> {
		try {
			const details = await this.dc.getProjectDetails({ token: dcToken, projectUuid })
			if (!details?.signers.length) return

			const reqRows = await db
				.select({
					id: meetingSignatureRequests.id,
					signerUserId: meetingSignatureRequests.signerUserId,
					status: meetingSignatureRequests.status,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
					)
				)

			const now = new Date()
			for (const row of reqRows) {
				const [user] = await db
					.select({ email: users.email })
					.from(users)
					.where(eq(users.id, row.signerUserId))
					.limit(1)
				const emailNorm = user?.email?.trim().toLowerCase()
				if (!emailNorm) continue

				const dcSigner = details.signers.find(s => s.email.trim().toLowerCase() === emailNorm)
				if (!dcSigner?.signedAt || row.status === "signed") continue

				await db
					.update(meetingSignatureRequests)
					.set({ status: "signed", signedAt: dcSigner.signedAt, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, row.id))
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(
				`Registry populate: meeting signature DC sync skipped for ${projectUuid.slice(0, 8)}… — ${msg.slice(0, 120)}`
			)
		}
	}

	private async syncMeetingSignaturesFromDocusignForRegistry(
		appointmentId: string,
		documentFileId: string,
		envelopeId: string
	): Promise<void> {
		try {
			const status = await this.docusign.getEnvelopeStatus(envelopeId)
			const reqRows = await db
				.select({
					id: meetingSignatureRequests.id,
					signerUserId: meetingSignatureRequests.signerUserId,
					status: meetingSignatureRequests.status,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
					)
				)

			const now = new Date()
			for (const row of reqRows) {
				if (row.status === "signed") continue
				const [user] = await db
					.select({ email: users.email })
					.from(users)
					.where(eq(users.id, row.signerUserId))
					.limit(1)
				const emailNorm = user?.email?.trim().toLowerCase()
				if (!emailNorm) continue

				const recipient = status.recipients.find(
					r =>
						r.email === emailNorm ||
						r.clientUserId === row.signerUserId ||
						r.clientUserId?.toLowerCase() === emailNorm
				)
				const completed =
					recipient?.status === "completed" ||
					recipient?.status === "signed" ||
					Boolean(recipient?.signedDateTime)
				if (!completed) continue

				const signedAt = recipient?.signedDateTime ? new Date(recipient.signedDateTime) : now
				await db
					.update(meetingSignatureRequests)
					.set({
						status: "signed",
						signedAt: Number.isNaN(signedAt.getTime()) ? now : signedAt,
						updatedAt: now,
					})
					.where(eq(meetingSignatureRequests.id, row.id))
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(
				`Registry populate: meeting signature DocuSign sync skipped for ${envelopeId.slice(0, 8)}… — ${msg.slice(0, 120)}`
			)
		}
	}

	private async buildPartiesForRegistryAct(
		enpUserId: string,
		enpDisplayName: string,
		signers: (typeof quicksignSigners.$inferSelect)[],
		meetingRows: { signerUserId: string; signerRole: string }[],
		enpEmailNorm: string
	): Promise<RegistryActParty[]> {
		if (meetingRows.length > 0) {
			const userIds = [...new Set(meetingRows.map(r => r.signerUserId))]
			const nameRows = await db
				.select({
					userId: users.id,
					email: users.email,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					clientFirst: clientProfiles.firstName,
					clientLast: clientProfiles.lastName,
				})
				.from(users)
				.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
				.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
				.where(inArray(users.id, userIds))
			const addresses = await this.loadScAddressesByUserId(userIds)

			const parties: RegistryActParty[] = meetingRows.map(r => {
				const u = nameRows.find(n => n.userId === r.signerUserId)
				const name =
					u?.firstName && u?.lastName
						? `${u.firstName} ${u.lastName}`.trim()
						: u?.clientFirst && u?.clientLast
							? `${u.clientFirst} ${u.clientLast}`.trim()
							: (u?.email?.split("@")[0] ?? "Signer")
				const role = notarialRegisterRoleLabel(r.signerRole)
				return {
					name,
					role,
					userId: r.signerUserId,
					email: u?.email ?? null,
					address: role === "Notary" ? null : (addresses.get(r.signerUserId) ?? null),
				}
			})
			if (!parties.some(p => p.role === "Notary")) {
				parties.push({ name: enpDisplayName, role: "Notary", userId: enpUserId })
			}
			return parties
		}

		const signerEmails = [
			...new Set(signers.map(s => s.email.trim().toLowerCase()).filter(Boolean)),
		]
		const signerUsers =
			signerEmails.length > 0
				? await db
						.select({ id: users.id, email: users.email })
						.from(users)
						.where(inArray(sql`lower(${users.email})`, signerEmails))
				: []
		const userIdByEmail = new Map(signerUsers.map(u => [u.email.trim().toLowerCase(), u.id]))
		const signerAddresses = await this.loadScAddressesByUserId([...userIdByEmail.values()])

		const parties: RegistryActParty[] = signers.map(s => {
			const emailNorm = s.email.trim().toLowerCase()
			const isNotary = Boolean(enpEmailNorm) && emailNorm === enpEmailNorm
			const userId = userIdByEmail.get(emailNorm) ?? null
			return {
				name: `${s.firstName} ${s.lastName}`.trim(),
				role: isNotary ? "Notary" : notarialRegisterRoleLabel(s.role),
				userId,
				email: emailNorm || null,
				address: isNotary || !userId ? null : (signerAddresses.get(userId) ?? null),
			}
		})
		if (!parties.some(p => p.role === "Notary")) {
			parties.push({ name: enpDisplayName, role: "Notary" })
		}
		return parties
	}

	/**
	 * Populate registry acts when a meeting ends (only trigger — no list-page DocOnChain calls).
	 * Per document: `GET /api/v2/projects/{uuid}`; insert only when DocOnChain reports COMPLETED.
	 * Idempotent per ENP + `doconchainProjectUuid`. PDF URLs are resolved on demand later.
	 */
	/** @deprecated Prefer meeting-end populate; kept for internal callers only. */
	async syncActForCompletedNotarization(args: {
		appointmentId: string
		enpUserId: string
		documentFileObjectId: string
		notarizedAt?: Date
	}): Promise<{ created: boolean }> {
		const { created } = await this.syncActsFromEndedMeeting({
			appointmentId: args.appointmentId,
			enpUserId: args.enpUserId,
			meetingEndedAt: args.notarizedAt ?? new Date(),
			onlyFileObjectId: args.documentFileObjectId,
		})
		return { created: created > 0 }
	}

	async syncActsFromEndedMeeting(args: {
		appointmentId: string
		enpUserId: string
		meetingEndedAt?: Date
		/** When set, only sync this meeting document. */
		onlyFileObjectId?: string
		/**
		 * Default false — rows stay internal until the meeting ends and appear in the notarial book.
		 * ENB signing passes true so acts exist for principal acknowledgments during the session.
		 */
		allowDuringActiveSession?: boolean
		/** When true, treat all meeting signers as signed even if DocOnChain status still lags. */
		allowWhenMeetingSignaturesComplete?: boolean
		/** When true, create registry acts once at least one principal has signed (staggered REN/IEN sessions). */
		allowPartialMeetingSignatures?: boolean
	}): Promise<{ created: number; skipped: number }> {
		const meetingEndedAt = args.meetingEndedAt ?? new Date()
		let created = 0
		let skipped = 0
		try {
			const [appt] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, args.appointmentId))
				.limit(1)
			if (!appt || appt.enpUserId !== args.enpUserId) return { created: 0, skipped: 0 }

			// Hard stop: cancelled bookings keep their reserved book month / executedAt.
			// Book-maintenance used to call this with allowDuringActiveSession and `new Date()`,
			// which moved October Doc Nos (e.g. Talip Doc 2) into November.
			if (!shouldSyncRegistryActsFromMeeting(appt.status)) {
				this.log.debug(
					`Registry populate skipped for ${appt.status} appointment ${args.appointmentId}`
				)
				return { created: 0, skipped: 0 }
			}

			if (!args.allowDuringActiveSession && appt.status !== "ended") {
				this.log.debug(
					`Registry populate deferred for appointment ${args.appointmentId} (status=${appt.status})`
				)
				return { created: 0, skipped: 0 }
			}

			/**
			 * Mid-session ENB drafts stay incomplete until End Session publishes the book entry.
			 * Re-syncs after the meeting ended must not demote published entries back to drafts.
			 */
			const publishWhenSessionEnded = !args.allowDuringActiveSession || appt.status === "ended"
			const midSessionIncompleteReason = MID_SESSION_INCOMPLETE_REASON

			const enpEmail = await this.loadEnpEmail(args.enpUserId)
			if (!enpEmail) {
				this.log.warn(
					`Registry populate skipped for appointment ${args.appointmentId}: ENP has no email for DocOnChain token`
				)
				return { created: 0, skipped: 0 }
			}
			const enpEmailNorm = enpEmail.toLowerCase()

			let dcToken: string | null = null
			try {
				dcToken = await this.dc.getAccessToken(enpEmail, { allowMock: false })
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				if (!this.docusign.isConfigured()) {
					this.log.warn(
						`Registry populate: DocOnChain token failed for appointment ${args.appointmentId}: ${msg.slice(0, 200)}`
					)
					return { created: 0, skipped: 0 }
				}
				this.log.debug(
					`Registry populate: DocOnChain token unavailable for appointment ${args.appointmentId}, continuing with DocuSign — ${msg.slice(0, 120)}`
				)
			}

			const [enpProf] = await db
				.select({
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					directoryBaseFeePhp: enpProfiles.directoryBaseFeePhp,
				})
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, args.enpUserId))
				.limit(1)
			const enpDisplayName = enpProf ? formatEnpPartyName(enpProf) : "Notary"
			const defaultFeePhp =
				enpProf?.directoryBaseFeePhp !== null &&
				enpProf?.directoryBaseFeePhp !== undefined &&
				enpProf.directoryBaseFeePhp > 0
					? enpProf.directoryBaseFeePhp
					: 500

			const docLinks = await db
				.select()
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, args.appointmentId))
				.orderBy(asc(appointmentDocuments.createdAt))

			type RegistrySyncCandidate = {
				link: (typeof docLinks)[number]
				project: typeof quicksignProjects.$inferSelect
				projectUuid: string
				signers: (typeof quicksignSigners.$inferSelect)[]
				titleBase: string
				executedAt: Date
				actType: RegistryAct["actType"]
				feePhp: number | null
				feeRemarks: string | null
				parties: { name: string; role: string }[]
				description: string
				/** QUA-609: sealed QSIGN package; completes regardless of session state. */
				publishToNotarialBook: boolean
			}

			const candidates: RegistrySyncCandidate[] = []

			for (const link of docLinks) {
				if (args.onlyFileObjectId && link.fileObjectId !== args.onlyFileObjectId) {
					continue
				}
				if (isSessionRecordingDocumentType(link.documentType)) {
					continue
				}
				const instrumentLabel =
					link.documentType?.trim() || link.displayName?.trim() || link.notarizationType?.trim()
				if (!instrumentLabel) {
					skipped++
					continue
				}

				// Prefer the QuickSign row that has a DocOnChain UUID. Duplicate shells
				// (null UUID + live UUID) used to make `.limit(1)` skip populate entirely.
				const projectsByAppointmentDoc = await db
					.select()
					.from(quicksignProjects)
					.where(
						and(
							eq(quicksignProjects.appointmentId, args.appointmentId),
							eq(quicksignProjects.documentFileObjectId, link.fileObjectId)
						)
					)
					.orderBy(desc(quicksignProjects.createdAt))

				let project = pickQuicksignProjectForRegistryPopulate(projectsByAppointmentDoc)
				if (!project) {
					const projectsByAppointmentOnly = await db
						.select()
						.from(quicksignProjects)
						.where(eq(quicksignProjects.appointmentId, args.appointmentId))
						.orderBy(desc(quicksignProjects.createdAt))
					project = pickQuicksignProjectForRegistryPopulate(
						projectsByAppointmentOnly.filter(p => p.documentFileObjectId === link.fileObjectId)
					)
				}
				if (!project) {
					const projectsByFile = await db
						.select()
						.from(quicksignProjects)
						.where(
							and(
								eq(quicksignProjects.enpUserId, args.enpUserId),
								eq(quicksignProjects.documentFileObjectId, link.fileObjectId)
							)
						)
						.orderBy(desc(quicksignProjects.createdAt))
					project = pickQuicksignProjectForRegistryPopulate(projectsByFile)
				}

				if (!project) {
					skipped++
					continue
				}

				project = await this.resolveProjectSigningModeForRegistry(project)

				const projectUuid = project.doconchainProjectUuid?.trim() ?? ""
				// QUA-609: a sealed QSIGN package is the completion event and carries no DocOnChain
				// UUID. Everything below that asks DocOnChain or DocuSign is skipped for it.
				const isSealedQsign = isSealedQsignProject(project)
				// A sealed QSIGN package is itself the end of the ceremony, so its entry is published.
				const publishToNotarialBook =
					publishWhenSessionEnded || isCompletedNotarizationProject(project)
				if (!projectUuid && project.signingMode !== "pre_signed" && !isSealedQsign) {
					skipped++
					continue
				}

				if (
					!args.allowWhenMeetingSignaturesComplete &&
					(await this.shouldDeferRegistryForReviewQueue({
						enpUserId: args.enpUserId,
						projectId: project.id,
					}))
				) {
					skipped++
					continue
				}

				const isPreSignedProject = project.signingMode === "pre_signed"
				const useDocusignLive = !isSealedQsign && usesDocusignForLiveSigning(project.signingMode)
				if (!isPreSignedProject && projectUuid && !isSealedQsign) {
					if (useDocusignLive) {
						await this.syncMeetingSignaturesFromDocusignForRegistry(
							args.appointmentId,
							link.fileObjectId,
							projectUuid
						)
					} else if (dcToken) {
						await this.syncMeetingSignaturesFromDoconchainForRegistry(
							args.appointmentId,
							link.fileObjectId,
							projectUuid,
							dcToken
						)
					}
				}
				const dcDetails =
					isPreSignedProject || !projectUuid || useDocusignLive || !dcToken || isSealedQsign
						? null
						: await this.dc.getProjectDetails({ token: dcToken, projectUuid })
				if (!dcDetails && !isPreSignedProject && !useDocusignLive && !isSealedQsign) {
					skipped++
					this.log.debug(
						`Registry populate: no DocOnChain project details for ${projectUuid.slice(0, 8)}… (appointment ${args.appointmentId})`
					)
					continue
				}
				const meetingRows = await this.loadMeetingSignatureRows(
					args.appointmentId,
					link.fileObjectId
				)
				const meetingSignaturesComplete =
					meetingRows.length > 0 && meetingRows.every(r => r.status === "signed")
				const meetingHasSignedPrincipal = meetingRows.some(
					r => r.signerRole === "principal" && r.status === "signed"
				)
				const isPreSigned = project.signingMode === "pre_signed"
				let dcCompleted =
					project.status === "completed" ||
					(dcDetails ? isDoconchainProjectCompleted(dcDetails) : false)
				if (useDocusignLive && projectUuid) {
					try {
						const envelopeStatus = await this.docusign.getEnvelopeStatus(projectUuid)
						dcCompleted =
							envelopeStatus.status === "completed" ||
							envelopeStatus.status === "signed" ||
							meetingSignaturesComplete
					} catch {
						dcCompleted = meetingSignaturesComplete
					}
				}
				if (
					!isPreSigned &&
					!dcCompleted &&
					!(args.allowWhenMeetingSignaturesComplete && meetingSignaturesComplete) &&
					!(args.allowPartialMeetingSignatures && meetingHasSignedPrincipal)
				) {
					skipped++
					this.log.debug(
						`Registry populate: DocOnChain project ${projectUuid.slice(0, 8)}… not COMPLETED at end (status=${dcDetails?.projectStatus ?? "—"})`
					)
					continue
				}
				if (isPreSigned && !meetingSignaturesComplete) {
					if (!args.allowDuringActiveSession) {
						skipped++
						this.log.debug(
							`Registry populate: pre-signed project ${projectUuid.slice(0, 8) || project.id.slice(0, 8)}… waiting for meeting signatures`
						)
						continue
					}
				}

				const signers = await db
					.select()
					.from(quicksignSigners)
					.where(eq(quicksignSigners.projectId, project.id))
					.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))

				const [fileRow] = await db
					.select()
					.from(fileObjects)
					.where(eq(fileObjects.id, link.fileObjectId))
					.limit(1)
				const titleBase =
					link.displayName?.trim() ||
					link.documentType?.trim() ||
					(fileRow ? fileLabelFromS3Key(fileRow.s3Key) : null) ||
					project.title
				const actType = mapMeetingDocumentTypeToActType(
					link.notarizationType ?? link.documentType,
					project.description,
					project.title
				)
				const reviewQuote = await this.loadReviewQuoteFeeForMeetingDocument({
					enpUserId: args.enpUserId,
					fileObjectId: link.fileObjectId,
					appointmentId: args.appointmentId,
				})
				const feePhp = resolveRegistryFeePhp({
					appointmentDocumentFeePhp: link.feePhp,
					appointmentDocumentEdstCount: link.edstCount,
					appointmentDocumentEdstAmountPhp:
						typeof link.edstAmountCentavos === "number" ? link.edstAmountCentavos / 100 : null,
					reviewDocumentFeePhp: reviewQuote?.feePhp,
					reviewDocumentEdstCount: reviewQuote?.edstCount,
					reviewDocumentEdstAmountPhp: reviewQuote?.edstAmountPhp,
					projectDescription: project.description,
					defaultFeePhp,
				})
				const feeRemarks = resolveRegistryFeeRemarks({
					appointmentDocumentFeeRemarks: link.feeRemarks,
					reviewDocumentFeeRemarks: reviewQuote?.feeRemarks,
				})
				const parties = await this.buildPartiesForRegistryAct(
					args.enpUserId,
					enpDisplayName,
					signers,
					meetingRows,
					enpEmailNorm
				)

				const executedAt = await this.resolveRegistryExecutedAtForProject({
					projectId: project.id,
					project,
					signers,
					meetingRows,
					meetingEndedAt,
				})

				let doconchainDocumentCode: string | null = null
				if (projectUuid && dcToken && !useDocusignLive) {
					try {
						doconchainDocumentCode = await this.dc.fetchVaultDocumentCode({
							token: dcToken,
							projectUuid,
						})
					} catch (e) {
						const msg = e instanceof Error ? e.message : String(e)
						this.log.debug(
							`Registry populate: vault document code skipped for ${projectUuid.slice(0, 8)}… — ${msg.slice(0, 120)}`
						)
					}
				}

				const existingAct = await this.findRegistryActForDocument({
					enpUserId: args.enpUserId,
					fileObjectId: link.fileObjectId,
					appointmentId: args.appointmentId,
					doconchainProjectUuid: projectUuid || null,
				})
				if (existingAct) {
					const refreshNow = new Date()
					await db
						.update(registryActs)
						.set({
							appointmentId: args.appointmentId,
							executedAt,
							parties,
							title: titleBase,
							actType,
							feePhp,
							feeRemarks,
							description: isSealedQsign
								? `${MEETING_FILE_DEDUPE_PREFIX}${link.fileObjectId}`
								: registryActDescription(
										projectUuid,
										link.fileObjectId,
										doconchainDocumentCode,
										isPreSignedProject ? "pre_signed" : "live"
									),
							...meetingSyncCompletionPatch(
								existingAct,
								publishToNotarialBook,
								midSessionIncompleteReason
							),
							updatedAt: refreshNow,
						})
						.where(eq(registryActs.id, existingAct.id))
					this.scheduleEnbBackup(existingAct.id)
					void this.tryPersistNotarizedPdfUrl(
						args.enpUserId,
						existingAct.id,
						link.fileObjectId,
						args.appointmentId
					)
					if (shouldScSyncAfterMeetingSync(existingAct, publishToNotarialBook)) {
						void this.tryScSyncRegistryActAfterInsert(args.enpUserId, existingAct.id)
					}
					skipped++
					continue
				}

				candidates.push({
					link,
					project,
					projectUuid,
					signers,
					titleBase,
					executedAt,
					actType,
					feePhp,
					feeRemarks,
					parties,
					publishToNotarialBook,
					description: isSealedQsign
						? `${MEETING_FILE_DEDUPE_PREFIX}${link.fileObjectId}`
						: registryActDescription(
								projectUuid,
								link.fileObjectId,
								doconchainDocumentCode,
								isPreSignedProject ? "pre_signed" : "live"
							),
				})
			}

			candidates.sort((a, b) => {
				const bySeal = a.executedAt.getTime() - b.executedAt.getTime()
				if (bySeal !== 0) return bySeal
				return a.link.createdAt.getTime() - b.link.createdAt.getTime()
			})

			for (const candidate of candidates) {
				const { publishToNotarialBook } = candidate
				const existingBeforeInsert = await this.findRegistryActForDocument({
					enpUserId: args.enpUserId,
					fileObjectId: candidate.link.fileObjectId,
					appointmentId: args.appointmentId,
					doconchainProjectUuid: candidate.projectUuid || null,
				})
				if (existingBeforeInsert) {
					const refreshNow = new Date()
					// Incomplete reserved/cancelled rows already carry a book month — never let a
					// later sync move executedAt into a different Manila month (Doc No gaps).
					const reservedBookNo = Number.parseInt(existingBeforeInsert.bookNo ?? "", 10)
					const candidateMonth = manilaYearMonth(candidate.executedAt).month
					const preserveReservedBookDate =
						existingBeforeInsert.completionStatus === "incomplete" &&
						Number.isFinite(reservedBookNo) &&
						reservedBookNo >= 1 &&
						reservedBookNo <= 12 &&
						candidateMonth !== reservedBookNo
					await db
						.update(registryActs)
						.set({
							appointmentId: args.appointmentId,
							executedAt: preserveReservedBookDate
								? existingBeforeInsert.executedAt
								: candidate.executedAt,
							parties: candidate.parties,
							title: candidate.titleBase,
							actType: candidate.actType,
							feePhp: candidate.feePhp,
							feeRemarks: candidate.feeRemarks,
							description: candidate.description,
							...meetingSyncCompletionPatch(
								existingBeforeInsert,
								publishToNotarialBook,
								midSessionIncompleteReason
							),
							updatedAt: refreshNow,
						})
						.where(eq(registryActs.id, existingBeforeInsert.id))
					this.scheduleEnbBackup(existingBeforeInsert.id)
					void this.tryPersistNotarizedPdfUrl(
						args.enpUserId,
						existingBeforeInsert.id,
						candidate.link.fileObjectId,
						args.appointmentId
					)
					if (shouldScSyncAfterMeetingSync(existingBeforeInsert, publishToNotarialBook)) {
						void this.tryScSyncRegistryActAfterInsert(args.enpUserId, existingBeforeInsert.id)
					}
					skipped++
					continue
				}

				const now = new Date()
				const identity = await this.fieldsForDocumentAct({
					enpUserId: args.enpUserId,
					fileObjectId: candidate.link.fileObjectId,
					executedAt: candidate.executedAt,
					completionStatus: publishToNotarialBook ? "completed" : "incomplete",
					incompleteReason: publishToNotarialBook ? null : midSessionIncompleteReason,
				})
				const [inserted] = await db
					.insert(registryActs)
					.values({
						enpUserId: args.enpUserId,
						appointmentId: args.appointmentId,
						actNumber: identity.actNumber,
						actType: candidate.actType,
						title: candidate.titleBase,
						parties: candidate.parties,
						executedAt: candidate.executedAt,
						documentUrl: null,
						bookNo: identity.bookNo,
						pageNo: identity.pageNo,
						feePhp: candidate.feePhp,
						feeRemarks: candidate.feeRemarks,
						description: candidate.description,
						scStatus: "draft",
						scSubmittedAt: null,
						scSyncedAt: null,
						scRejectionReason: null,
						scExternalRef: null,
						scEnvironment: null,
						storageExpiresAt: computeInitialStorageExpiresAt(candidate.executedAt),
						entryNumber: identity.entryNumber,
						completionStatus: identity.completionStatus,
						incompleteReason: identity.incompleteReason,
						incompleteCircumstances: identity.incompleteCircumstances,
						createdAt: now,
						updatedAt: now,
					})
					.returning()
				created++
				if (inserted) {
					this.scheduleEnbBackup(inserted.id)
					void this.tryPersistNotarizedPdfUrl(
						args.enpUserId,
						inserted.id,
						candidate.link.fileObjectId,
						args.appointmentId
					)
					// Mid-session ENB populate must not SC-sync yet — early NRIDs race onto sibling
					// stamp rows and surface as duplicate Synced entries (often with ₱0 fees).
					if (publishToNotarialBook) {
						void this.tryScSyncRegistryActAfterInsert(args.enpUserId, inserted.id)
					}
				}
			}

			await this.backfillMissingEnbBookPages(args.enpUserId, meetingEndedAt)

			const summary = `Ended meeting ${args.appointmentId}: ${created} registry act(s) created, ${skipped} document(s) skipped`
			if (created === 0 && skipped > 0) {
				// Existing acts also increment skipped — only warn when nothing was already on file.
				const [existing] = await db
					.select({ id: registryActs.id })
					.from(registryActs)
					.where(eq(registryActs.appointmentId, args.appointmentId))
					.limit(1)
				if (!existing) {
					this.log.warn(`${summary} — check debug logs for DocOnChain COMPLETED / dedupe skips`)
				} else {
					this.log.debug(summary)
				}
			} else {
				this.log.log(summary)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(
				`Registry populate failed for appointment ${args.appointmentId}: ${msg.slice(0, 500)}`
			)
		}
		return { created, skipped }
	}

	private async tryPersistNotarizedPdfUrl(
		enpUserId: string,
		actId: string,
		documentFileObjectId: string,
		appointmentId?: string | null
	): Promise<void> {
		try {
			const url = await this.resolveNotarizedPdfUrlForRegistryAct(
				enpUserId,
				documentFileObjectId,
				appointmentId
			)
			if (!url) return
			await db
				.update(registryActs)
				.set({
					documentUrl: url,
					// Seal = notarized for this document even mid multi-doc session.
					completionStatus: "completed",
					incompleteReason: null,
					incompleteCircumstances: null,
					updatedAt: new Date(),
				})
				.where(eq(registryActs.id, actId))
			this.scheduleEnbBackup(actId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(`Notarized PDF backfill skipped for act ${actId}: ${msg.slice(0, 160)}`)
		}
	}

	/**
	 * Backfill the sealed notarized PDF URL onto an existing registry act so the
	 * ledger stops reporting "pending upload to ENF" once the document is sealed.
	 * Idempotent and safe to call repeatedly (no-op when the URL is already set or
	 * the sealed PDF is not yet retrievable from DocOnChain).
	 */
	async ensureNotarizedDocumentUrlForDocument(
		enpUserId: string,
		documentFileObjectId: string,
		appointmentId?: string | null
	): Promise<void> {
		const fileObjectId = documentFileObjectId.trim()
		if (!fileObjectId) return
		const throttleKey = `${enpUserId}:${fileObjectId}:${appointmentId ?? ""}`
		const lastAttempt = this.notarizedUrlBackfillAt.get(throttleKey) ?? 0
		if (Date.now() - lastAttempt < this.notarizedUrlBackfillThrottleMs) return

		const act = await this.findRegistryActForDocument({
			enpUserId,
			fileObjectId,
			appointmentId: appointmentId ?? null,
		})
		if (!act) return

		// URL already present but still incomplete (pre-fix mid-session path) — promote.
		const sealedPromotion = sealedActCompletionPromotion(act)
		if (act.documentUrl?.trim()) {
			if (sealedPromotion) {
				await db
					.update(registryActs)
					.set({ ...sealedPromotion, updatedAt: new Date() })
					.where(eq(registryActs.id, act.id))
				this.scheduleEnbBackup(act.id)
			}
			return
		}

		this.notarizedUrlBackfillAt.set(throttleKey, Date.now())
		await this.tryPersistNotarizedPdfUrl(enpUserId, act.id, fileObjectId, appointmentId ?? null)
	}

	/**
	 * If the ENP's latest ended meeting is missing registry rows for any of its documents,
	 * run populate once (e.g. multi-doc review queue deferred earlier, or populate failed at end).
	 */
	async repopulateLatestEndedMeetingIfMissing(enpUserId: string): Promise<void> {
		const [latestEnded] = await db
			.select({ id: appointments.id, updatedAt: appointments.updatedAt })
			.from(appointments)
			.where(and(eq(appointments.enpUserId, enpUserId), eq(appointments.status, "ended")))
			.orderBy(desc(appointments.updatedAt))
			.limit(1)
		if (!latestEnded) return

		const docs = (
			await db
				.select({
					fileObjectId: appointmentDocuments.fileObjectId,
					documentType: appointmentDocuments.documentType,
				})
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, latestEnded.id))
		).filter(doc => !isSessionRecordingDocumentType(doc.documentType))

		let needsPopulate = docs.length === 0
		if (docs.length > 0) {
			needsPopulate = false
			for (const doc of docs) {
				if (!doc.fileObjectId) continue
				const marker = `${MEETING_FILE_DEDUPE_PREFIX}${doc.fileObjectId}`
				const [act] = await db
					.select({
						id: registryActs.id,
						completionStatus: registryActs.completionStatus,
						incompleteReason: registryActs.incompleteReason,
						parties: registryActs.parties,
					})
					.from(registryActs)
					.where(
						and(
							eq(registryActs.appointmentId, latestEnded.id),
							like(registryActs.description, `%${marker}%`)
						)
					)
					.limit(1)
				// Reserved shells (empty parties / awaiting session) still need populate.
				if (!act || registryActNeedsMeetingPopulate(act)) {
					needsPopulate = true
					break
				}
			}
		} else {
			const existing = await db
				.select({
					id: registryActs.id,
					completionStatus: registryActs.completionStatus,
					incompleteReason: registryActs.incompleteReason,
					parties: registryActs.parties,
				})
				.from(registryActs)
				.where(eq(registryActs.appointmentId, latestEnded.id))
			if (existing.length > 0 && !existing.some(registryActNeedsMeetingPopulate)) return
			needsPopulate = true
		}

		if (!needsPopulate) return

		await this.syncActsFromEndedMeeting({
			appointmentId: latestEnded.id,
			enpUserId,
			meetingEndedAt: latestEnded.updatedAt,
			allowWhenMeetingSignaturesComplete: true,
		})
	}

	/** Re-sync recent meeting registry rows so executedAt reflects the latest signature, not the first partial sign. */
	private async refreshRecentRegistryExecutedDates(enpUserId: string): Promise<void> {
		const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
		const recentAppointments = await db
			.selectDistinct({ appointmentId: registryActs.appointmentId })
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, enpUserId),
					isNotNull(registryActs.appointmentId),
					gte(registryActs.createdAt, cutoff)
				)
			)
			.limit(8)

		for (const { appointmentId } of recentAppointments) {
			if (!appointmentId) continue
			const [apt] = await db
				.select({
					id: appointments.id,
					enpUserId: appointments.enpUserId,
					status: appointments.status,
					updatedAt: appointments.updatedAt,
				})
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (!apt || apt.enpUserId !== enpUserId) continue
			// Cancelled (and other non-live) appointments must keep their reserved book date.
			// Using `new Date()` here moved October Doc Nos into later monthly books.
			if (!shouldRefreshRegistryExecutedAt(apt.status)) continue
			try {
				await this.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId,
					meetingEndedAt: apt.status === "ended" ? apt.updatedAt : new Date(),
					allowDuringActiveSession: apt.status === "in_session",
					allowWhenMeetingSignaturesComplete: true,
					// Never deepen partial mid-session book rows from a book-maintenance refresh.
					allowPartialMeetingSignatures: false,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(
					`Registry executedAt refresh skipped for appointment ${appointmentId}: ${msg.slice(0, 160)}`
				)
			}
		}
	}

	/**
	 * Heavy, self-healing maintenance run before the notarial book read: re-syncs recent executed
	 * dates (external DocOnChain calls) and consolidates duplicate acts (DB writes). This is
	 * best-effort — the read already hides duplicates in memory and shows stored dates — so the
	 * notarial book endpoint runs it in the background instead of blocking every load.
	 */
	async runDeferredRegistryMaintenance(enpUserId: string): Promise<void> {
		await this.refreshRecentRegistryExecutedDates(enpUserId)
		await this.backfillMissingEnbBookPages(enpUserId, new Date())

		const removedStamps = await this.purgeUnresolvedDoconchainStampActs(enpUserId)
		if (removedStamps > 0) {
			this.log.warn(
				`Purged ${removedStamps} unresolved DocOnChain stamp act(s) for ENP ${enpUserId.slice(0, 8)}…`
			)
		}

		const backfilledCancelledParties =
			await this.backfillCancelledActPartiesFromClient(enpUserId)
		if (backfilledCancelledParties > 0) {
			this.log.warn(
				`Backfilled principal on ${backfilledCancelledParties} cancelled registry act(s) for ENP ${enpUserId.slice(0, 8)}…`
			)
		}

		const backfilledFees = await this.backfillMissingRegistryFees(enpUserId)
		if (backfilledFees > 0) {
			this.log.warn(
				`Backfilled fee on ${backfilledFees} registry act(s) for ENP ${enpUserId.slice(0, 8)}…`
			)
		}

		const removed = await this.consolidateDuplicateRegistryActs(enpUserId)
		if (removed > 0) {
			this.log.warn(
				`Consolidated ${removed} duplicate registry act(s) for ENP ${enpUserId.slice(0, 8)}…`
			)
		}

		void this.autoSyncPendingScActs(enpUserId).catch(e => {
			this.log.debug(`SC auto-sync skipped: ${e instanceof Error ? e.message : e}`)
		})
	}

	async getLedgerSignature(enpUserId: string): Promise<EnpLedgerSignature> {
		return getEnpLedgerSignatureDto(enpUserId)
	}

	/** Super-admin list of ENPs who have book entries a principal was actually written onto. */
	async listAdminEnpNotarialBooks() {
		const actRows = await db
			.select({
				enpUserId: registryActs.enpUserId,
				parties: registryActs.parties,
			})
			.from(registryActs)

		const counts = new Map<string, number>()
		for (const row of actRows) {
			if (isPendingPrincipalBookEntry(row)) continue
			counts.set(row.enpUserId, (counts.get(row.enpUserId) ?? 0) + 1)
		}
		const ids = [...counts.keys()]
		if (ids.length === 0) return []

		const enps = await db
			.select({
				userId: enpProfiles.userId,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				email: users.email,
				commissionNumber: enpProfiles.npnCommissionNo,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(
				and(inArray(enpProfiles.userId, ids), buildApprovedEnpFilter(), isNull(users.deletedAt))
			)

		return enps
			.map(enp => ({
				enpUserId: enp.userId,
				name: formatEnpPartyName(enp),
				email: enp.email ?? null,
				commissionNumber: enp.commissionNumber?.trim() || null,
				actCount: counts.get(enp.userId) ?? 0,
			}))
			.sort((a, b) => a.name.localeCompare(b.name))
	}

	/**
	 * Super-admin: every ENP for a monthly book — including ENPs with zero entries
	 * who have not submitted yet — so oversight never hides empty books.
	 */
	async listAdminMonthlyBookSubmissions(
		bookYearKey: string
	): Promise<AdminMonthlyBookSubmission[]> {
		const bookLabel = this.formatMonthlyBookLabel(bookYearKey)
		const [yearStr, monthStr] = bookYearKey.split("-")
		const year = Number.parseInt(yearStr ?? "", 10)
		const month = Number.parseInt(monthStr ?? "", 10)
		if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
			throw new BadRequestException(`Invalid monthly book ${bookYearKey}.`)
		}
		const { start: monthStart, end: monthEnd } = manilaMonthBounds(year, month)

		const [enps, submissions, actRows] = await Promise.all([
			db
				.select({
					userId: enpProfiles.userId,
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					email: users.email,
					commissionNumber: enpProfiles.npnCommissionNo,
					cityProvince: enpProfiles.cityProvince,
					notaryAddress: enpProfiles.notaryAddress,
				})
				.from(enpProfiles)
				.innerJoin(users, eq(users.id, enpProfiles.userId))
				.where(and(buildApprovedEnpFilter(), isNull(users.deletedAt))),
			db
				.select({
					enpUserId: enpMonthlyNotarialBookSubmissions.enpUserId,
					entryCount: enpMonthlyNotarialBookSubmissions.entryCount,
					emailedAt: enpMonthlyNotarialBookSubmissions.emailedAt,
					scpStatus: enpMonthlyNotarialBookSubmissions.scpStatus,
					scpSubmittedAt: enpMonthlyNotarialBookSubmissions.scpSubmittedAt,
					scpMessage: enpMonthlyNotarialBookSubmissions.scpMessage,
				})
				.from(enpMonthlyNotarialBookSubmissions)
				.where(eq(enpMonthlyNotarialBookSubmissions.bookYearKey, bookYearKey)),
			db
				.select({
					enpUserId: registryActs.enpUserId,
					actType: registryActs.actType,
					parties: registryActs.parties,
				})
				.from(registryActs)
				.where(
					and(gte(registryActs.executedAt, monthStart), lt(registryActs.executedAt, monthEnd))
				),
		])

		const submissionByEnp = new Map(submissions.map(row => [row.enpUserId, row]))
		const entryCounts = new Map<string, number>()
		const actTypesByEnp = new Map<string, Set<string>>()
		for (const row of actRows) {
			if (isPendingPrincipalBookEntry(row)) continue
			entryCounts.set(row.enpUserId, (entryCounts.get(row.enpUserId) ?? 0) + 1)
			const types = actTypesByEnp.get(row.enpUserId) ?? new Set<string>()
			if (row.actType) types.add(row.actType)
			actTypesByEnp.set(row.enpUserId, types)
		}

		return enps
			.map(enp => {
				const submission = submissionByEnp.get(enp.userId)
				const liveCount = entryCounts.get(enp.userId) ?? 0
				const location = enp.cityProvince?.trim() || enp.notaryAddress?.trim() || null
				return {
					enpUserId: enp.userId,
					name: formatEnpPartyName(enp),
					email: enp.email ?? null,
					commissionNumber: enp.commissionNumber?.trim() || null,
					location,
					bookYearKey,
					bookLabel,
					entryCount: submission?.entryCount ?? liveCount,
					actTypes: [...(actTypesByEnp.get(enp.userId) ?? [])].sort(),
					emailedAt: submission?.emailedAt?.toISOString() ?? null,
					scpStatus: submission?.scpStatus ?? null,
					scpSubmittedAt: submission?.scpSubmittedAt?.toISOString() ?? null,
					scpMessage: submission?.scpMessage ?? null,
				}
			})
			.sort((a, b) => a.name.localeCompare(b.name))
	}

	/**
	 * Persist email / SCP outcome for one ENP monthly book so super-admin can track submissions.
	 * Merges with an existing row so a later SCP upload does not clear an earlier ENF email.
	 * Sends the ENP a one-time confirmation email when the book is on file.
	 */
	private async recordMonthlyBookSubmission(
		enpUserId: string,
		bookYearKey: string,
		patch: {
			entryCount?: number
			emailedAt?: Date | null
			scpStatus?: "submitted" | "failed" | "skipped" | null
			scpSubmittedAt?: Date | null
			scpMessage?: string | null
		}
	): Promise<void> {
		const now = new Date()
		const [existing] = await db
			.select({
				id: enpMonthlyNotarialBookSubmissions.id,
				entryCount: enpMonthlyNotarialBookSubmissions.entryCount,
				emailedAt: enpMonthlyNotarialBookSubmissions.emailedAt,
				scpStatus: enpMonthlyNotarialBookSubmissions.scpStatus,
				scpSubmittedAt: enpMonthlyNotarialBookSubmissions.scpSubmittedAt,
				scpMessage: enpMonthlyNotarialBookSubmissions.scpMessage,
				confirmationEmailedAt: enpMonthlyNotarialBookSubmissions.confirmationEmailedAt,
				createdAt: enpMonthlyNotarialBookSubmissions.createdAt,
			})
			.from(enpMonthlyNotarialBookSubmissions)
			.where(
				and(
					eq(enpMonthlyNotarialBookSubmissions.enpUserId, enpUserId),
					eq(enpMonthlyNotarialBookSubmissions.bookYearKey, bookYearKey)
				)
			)
			.limit(1)

		// Keep the first email timestamp when a later SCP-only upsert runs.
		const mergedEmailedAt =
			patch.emailedAt !== undefined
				? (existing?.emailedAt ?? patch.emailedAt)
				: (existing?.emailedAt ?? null)

		const values = {
			enpUserId,
			bookYearKey,
			entryCount: patch.entryCount !== undefined ? patch.entryCount : (existing?.entryCount ?? 0),
			emailedAt: mergedEmailedAt,
			scpStatus: patch.scpStatus !== undefined ? patch.scpStatus : (existing?.scpStatus ?? null),
			scpSubmittedAt:
				patch.scpSubmittedAt !== undefined
					? patch.scpSubmittedAt
					: (existing?.scpSubmittedAt ?? null),
			scpMessage:
				patch.scpMessage !== undefined ? patch.scpMessage : (existing?.scpMessage ?? null),
			updatedAt: now,
		}

		await db
			.insert(enpMonthlyNotarialBookSubmissions)
			.values({
				id: existing?.id ?? crypto.randomUUID(),
				...values,
				confirmationEmailedAt: existing?.confirmationEmailedAt ?? null,
				createdAt: existing?.createdAt ?? now,
			})
			.onConflictDoUpdate({
				target: [
					enpMonthlyNotarialBookSubmissions.enpUserId,
					enpMonthlyNotarialBookSubmissions.bookYearKey,
				],
				set: {
					entryCount: values.entryCount,
					emailedAt: values.emailedAt,
					scpStatus: values.scpStatus,
					scpSubmittedAt: values.scpSubmittedAt,
					scpMessage: values.scpMessage,
					updatedAt: values.updatedAt,
				},
			})

		const submittedOnFile =
			(values.emailedAt !== null && values.emailedAt !== undefined) ||
			values.scpStatus === "submitted" ||
			(values.scpSubmittedAt !== null && values.scpSubmittedAt !== undefined)
		if (submittedOnFile && !existing?.confirmationEmailedAt) {
			await this.notifyMonthlyBookSubmittedIfNeeded({
				enpUserId,
				bookYearKey,
				entryCount: values.entryCount,
				submittedAt: values.scpSubmittedAt ?? values.emailedAt ?? now,
			})
		}
	}

	/**
	 * One-time confirmation to the ENP that their monthly book was recorded as submitted.
	 * Marks `confirmationEmailedAt` only after a successful send so retries remain possible.
	 */
	private async notifyMonthlyBookSubmittedIfNeeded(args: {
		enpUserId: string
		bookYearKey: string
		entryCount: number
		submittedAt: Date
	}): Promise<boolean> {
		try {
			const [user] = await db
				.select({ email: users.email, name: users.name })
				.from(users)
				.where(eq(users.id, args.enpUserId))
				.limit(1)
			const email = user?.email?.trim()
			if (!email) {
				this.log.warn(
					`monthly_notarial_book_submitted skipped — no email enp=${args.enpUserId} book=${args.bookYearKey}`
				)
				return false
			}

			await this.email.sendTransactional(email, "monthly_notarial_book_submitted", {
				name: user?.name ?? "",
				bookLabel: this.formatMonthlyBookLabel(args.bookYearKey),
				entryCount: String(args.entryCount),
				submittedAt: args.submittedAt.toISOString(),
				registryUrl: `${publicAppUrl()}/registry`,
			})

			const now = new Date()
			await db
				.update(enpMonthlyNotarialBookSubmissions)
				.set({ confirmationEmailedAt: now, updatedAt: now })
				.where(
					and(
						eq(enpMonthlyNotarialBookSubmissions.enpUserId, args.enpUserId),
						eq(enpMonthlyNotarialBookSubmissions.bookYearKey, args.bookYearKey),
						isNull(enpMonthlyNotarialBookSubmissions.confirmationEmailedAt)
					)
				)
			return true
		} catch (error) {
			this.log.error(
				`Failed to send monthly_notarial_book_submitted enp=${args.enpUserId} book=${args.bookYearKey}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			return false
		}
	}

	/**
	 * Emails ENPs who already submitted a monthly book before confirmation mail existed.
	 * Safe to re-run: only rows with null `confirmationEmailedAt` are considered.
	 */
	async backfillMonthlyBookSubmissionEmails(opts?: {
		dryRun?: boolean
	}): Promise<{ candidates: number; sent: number; skipped: number; failed: number }> {
		const dryRun = opts?.dryRun === true
		const rows = await db
			.select({
				enpUserId: enpMonthlyNotarialBookSubmissions.enpUserId,
				bookYearKey: enpMonthlyNotarialBookSubmissions.bookYearKey,
				entryCount: enpMonthlyNotarialBookSubmissions.entryCount,
				emailedAt: enpMonthlyNotarialBookSubmissions.emailedAt,
				scpSubmittedAt: enpMonthlyNotarialBookSubmissions.scpSubmittedAt,
				scpStatus: enpMonthlyNotarialBookSubmissions.scpStatus,
			})
			.from(enpMonthlyNotarialBookSubmissions)
			.where(
				and(
					isNull(enpMonthlyNotarialBookSubmissions.confirmationEmailedAt),
					or(
						isNotNull(enpMonthlyNotarialBookSubmissions.emailedAt),
						isNotNull(enpMonthlyNotarialBookSubmissions.scpSubmittedAt),
						eq(enpMonthlyNotarialBookSubmissions.scpStatus, "submitted")
					)
				)
			)

		let sent = 0
		let skipped = 0
		let failed = 0
		for (const row of rows) {
			const submittedAt = row.scpSubmittedAt ?? row.emailedAt ?? new Date()
			if (dryRun) {
				this.log.log(
					`[dry-run] would email monthly book confirmation enp=${row.enpUserId} book=${row.bookYearKey}`
				)
				sent += 1
				continue
			}
			const ok = await this.notifyMonthlyBookSubmittedIfNeeded({
				enpUserId: row.enpUserId,
				bookYearKey: row.bookYearKey,
				entryCount: row.entryCount,
				submittedAt,
			})
			if (ok) sent += 1
			else {
				const [user] = await db
					.select({ email: users.email })
					.from(users)
					.where(eq(users.id, row.enpUserId))
					.limit(1)
				if (!user?.email?.trim()) skipped += 1
				else failed += 1
			}
		}

		return { candidates: rows.length, sent, skipped, failed }
	}

	/**
	 * The ENP's visible notarial book, plus the header facts the ledger export prints.
	 * Pending principal rows stay out because this uses {@link findAllForEnp}.
	 */
	async getAdminEnpNotarialBook(enpUserId: string) {
		const [enp] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				middleName: enpProfiles.middleName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				rollNo: enpProfiles.rollNo,
				rollDate: enpProfiles.rollDate,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				notaryAddress: enpProfiles.notaryAddress,
				ledgerSignatureImageData: enpProfiles.ledgerSignatureImageData,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!enp) return null

		const name = [enp.firstName, enp.middleName, enp.lastName, enp.suffix]
			.map(part => part?.trim() ?? "")
			.filter(Boolean)
			.join(" ")

		const acts = await this.findAllForEnp(enpUserId, { runMaintenance: false })
		return {
			enpUserId,
			profile: {
				name: name || "Notary",
				namePrefix: enp.prefix?.trim() || null,
				rollNumber: enp.rollNo?.trim() || null,
				commissionNumber: enp.npnCommissionNo?.trim() || null,
				rollDate: enp.rollDate?.toISOString() ?? null,
				commissionExpiry: enp.commissionValidUntil?.toISOString() ?? null,
				officeAddress: enp.notaryAddress?.trim() || null,
			},
			ledgerSignatureImageData:
				(await loadEnpDigitalSignature(enpUserId)).resolved?.imageDataUrl ?? null,
			acts,
		}
	}

	async saveLedgerSignature(
		enpUserId: string,
		imageData: string | null
	): Promise<EnpLedgerSignature> {
		const now = new Date()
		const [row] = await db
			.update(enpProfiles)
			.set({
				ledgerSignatureImageData: imageData,
				ledgerSignatureUpdatedAt: imageData ? now : null,
				updatedAt: now,
			})
			.where(eq(enpProfiles.userId, enpUserId))
			.returning({
				imageData: enpProfiles.ledgerSignatureImageData,
				updatedAt: enpProfiles.ledgerSignatureUpdatedAt,
			})
		if (!row) throw new NotFoundException("ENP profile not found")
		return getEnpLedgerSignatureDto(enpUserId)
	}

	/** Acts left as mid-session drafts after their meeting ended belong in the book as completed. */
	private async repairDemotedEndedSessionActs(enpUserId: string): Promise<void> {
		try {
			const repaired = await db
				.update(registryActs)
				.set({
					completionStatus: "completed",
					incompleteReason: null,
					incompleteCircumstances: null,
					updatedAt: new Date(),
				})
				.where(
					and(
						eq(registryActs.enpUserId, enpUserId),
						eq(registryActs.completionStatus, "incomplete"),
						eq(registryActs.incompleteReason, MID_SESSION_INCOMPLETE_REASON),
						inArray(
							registryActs.appointmentId,
							db
								.select({ id: appointments.id })
								.from(appointments)
								.where(and(eq(appointments.enpUserId, enpUserId), eq(appointments.status, "ended")))
						)
					)
				)
				.returning({ id: registryActs.id })
			if (repaired.length > 0) {
				this.log.log(
					`Restored ${repaired.length} ended-session act(s) to completed for ENP ${enpUserId}`
				)
			}
		} catch (e) {
			this.log.warn(`Ended-session act repair skipped: ${e instanceof Error ? e.message : e}`)
		}
	}

	/**
	 * QUA-609: a QSIGN act whose package was sealed but which is still incomplete (reserved at
	 * quote payment, sealed before the seal completed acts, or a seal-time write that failed).
	 * Completes it, and only it: the project must be a QSIGN project with a sealed package
	 * (completed status, package file, seal time). Acts of unsealed or abandoned sessions are never
	 * selected, so they stay incomplete. Idempotent; the same completion the seal runs.
	 */
	private async repairSealedQsignIncompleteActs(enpUserId: string): Promise<void> {
		try {
			const stuck = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(
					and(
						eq(registryActs.enpUserId, enpUserId),
						eq(registryActs.completionStatus, "incomplete"),
						inArray(registryActs.incompleteReason, [...SEAL_REPAIRABLE_INCOMPLETE_REASONS]),
						like(registryActs.description, "%qlegal-file:%")
					)
				)
			const fileIds = [
				...new Set(
					stuck
						.map(act => documentFileObjectIdOfAct(act.description))
						.filter((id): id is string => !!id)
				),
			]
			if (fileIds.length === 0) return

			const sealed = await db
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					appointmentId: quicksignProjects.appointmentId,
					sealedAt: quicksignProjects.sealedAt,
				})
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.enpUserId, enpUserId),
						eq(quicksignProjects.signingProvider, "qsign"),
						eq(quicksignProjects.status, "completed"),
						isNotNull(quicksignProjects.notarizedFileObjectId),
						isNotNull(quicksignProjects.sealedAt),
						inArray(quicksignProjects.documentFileObjectId, fileIds)
					)
				)
				.orderBy(asc(quicksignProjects.sealedAt), asc(quicksignProjects.id))
			let repaired = 0
			for (const project of sealed) {
				const result = await completeRegistryActsForSealedQsignProject(
					db,
					project,
					new Date(),
					"repair"
				)
				repaired += result.completed
			}
			if (repaired > 0) {
				this.log.log(`Completed ${repaired} sealed QSIGN act(s) for ENP ${enpUserId}`)
			}
		} catch (e) {
			this.log.warn(`Sealed QSIGN act repair skipped: ${e instanceof Error ? e.message : e}`)
		}
	}

	async findAllForEnp(
		enpUserId: string,
		opts?: {
			runMaintenance?: boolean
			/** The ENP's own notarial book view: decrypt qsign verification-page passwords. */
			revealQsignPasswords?: boolean
		}
	): Promise<RegistryAct[]> {
		// The monthly-submission path needs fully-reconciled data, so maintenance runs inline there.
		// The notarial book list passes `runMaintenance: false` and schedules it in the background.
		if (opts?.runMaintenance ?? true) {
			await this.runDeferredRegistryMaintenance(enpUserId)
		}

		await this.repairDemotedEndedSessionActs(enpUserId)
		await this.repairSealedQsignIncompleteActs(enpUserId)

		const rows = await db
			.select({
				row: registryActs,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.description,
				appointmentLocation: appointments.location,
				appointmentStatus: appointments.status,
				appointmentCancelReason: appointments.declineReason,
			})
			.from(registryActs)
			.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
			.where(
				and(
					eq(registryActs.enpUserId, enpUserId),
					// Hide mid-session reserved drafts. Completed/void IEN and REN acts are
					// listed even while the appointment is still in_session or confirmed.
					notarialBookListVisibilityWhere()
				)
			)
			.orderBy(desc(registryActs.executedAt), desc(registryActs.createdAt))

		await this.backfillMissingEntryNumbers(rows.map(r => r.row).filter(r => !r.entryNumber?.trim()))

		const canonicalRowIds = new Set(
			this.dedupeRegistryActRows(rows.map(r => r.row)).map(row => row.id)
		)
		const visibleRows = rows.filter(({ row, appointmentStatus }) => {
			if (!canonicalRowIds.has(row.id)) return false
			if (shouldHideUnresolvedStampAct(row, appointmentStatus ?? null)) return false
			return shouldKeepNotarialBookRow({
				completionStatus: row.completionStatus,
				appointmentStatus: appointmentStatus ?? null,
				hideUnresolvedStamp: false,
				pendingPrincipal: isPendingPrincipalBookEntry(row),
			})
		})

		const resolvedParties = await Promise.all(
			visibleRows.map(({ row }) => this.resolveScPartiesForAct(row))
		)
		const acts = visibleRows.map(
			(
				{
					row,
					sessionMode,
					appointmentPurpose,
					appointmentLocation,
					appointmentStatus,
					appointmentCancelReason,
				},
				index
			) => ({
				...rowToAct(
					{ ...row, parties: resolvedParties[index] ?? row.parties },
					sessionMode ?? null,
					appointmentPurpose
				),
				appointmentLocation: appointmentLocation?.trim() || null,
				appointmentStatus: appointmentStatus ?? null,
				appointmentCancelReason: appointmentCancelReason?.trim() || null,
			})
		)

		// Each enrichment step reads only base act fields (never another step's output), so they can
		// run in parallel and be merged by index instead of in a serial chain of round-trips.
		const [
			withSignatures,
			withIenAttestations,
			withLocations,
			withIdentityEvidence,
			withSigningModes,
			withPasswords,
			withAccessRequests,
			withPurposes,
			withEdst,
		] = await Promise.all([
			this.attachPrincipalEnbSignatures(acts),
			this.attachIenNotarialAttestations(acts),
			this.attachNotarizationLocations(acts),
			resolvePartyIdentityEvidenceForActs(acts, this.hypervergeKycLogs),
			this.attachSigningModes(acts),
			this.attachDocumentPasswords(acts, {
				revealQsignPasswords: opts?.revealQsignPasswords ?? false,
			}),
			this.attachEnbAccessRequests(enpUserId, acts),
			this.attachPurposeOfNotarization(acts),
			attachQuotedEdstAmounts(acts),
		])

		return acts.map((base, i) => ({
			...base,
			principalEnbSignatures:
				withSignatures[i]?.principalEnbSignatures ?? base.principalEnbSignatures,
			ienNotarialAttestations:
				withIenAttestations[i]?.ienNotarialAttestations ?? base.ienNotarialAttestations,
			notarizationLocation: withLocations[i]?.notarizationLocation ?? base.notarizationLocation,
			partySigningLocations: withLocations[i]?.partySigningLocations ?? base.partySigningLocations,
			preSignedFacts: withLocations[i]?.preSignedFacts ?? base.preSignedFacts,
			partyIdentityEvidence:
				withIdentityEvidence[i]?.partyIdentityEvidence ?? base.partyIdentityEvidence,
			signingMode: withSigningModes[i]?.signingMode ?? base.signingMode,
			documentPassword: withPasswords[i]?.documentPassword ?? base.documentPassword,
			qsignVerificationCode: withPasswords[i]?.qsignVerificationCode ?? null,
			enbAccessRequests: withAccessRequests[i]?.enbAccessRequests ?? base.enbAccessRequests,
			purposeOfNotarization: withPurposes[i]?.purposeOfNotarization ?? null,
			edstAmountPhp: withEdst[i]?.edstAmountPhp ?? null,
		}))
	}

	async getStatsForEnp(enpUserId: string): Promise<EnpRegistryStats> {
		const now = new Date()
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
		const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1)
		const visibilityWhere = and(
			eq(registryActs.enpUserId, enpUserId),
			notarialBookCompletedVisibilityWhere()
		)
		const pendingScWhere = and(
			eq(registryActs.enpUserId, enpUserId),
			inArray(registryActs.completionStatus, ["completed", "incomplete"]),
			notarialBookListVisibilityWhere(),
			inArray(registryActs.scStatus, [
				"draft",
				"pending_upload",
				"uploaded",
				"pending_review",
				"sync_failed",
				"rejected",
			])
		)
		const syncedWhere = and(
			eq(registryActs.enpUserId, enpUserId),
			inArray(registryActs.completionStatus, ["completed", "incomplete"]),
			notarialBookListVisibilityWhere(),
			inArray(registryActs.scStatus, ["synced", "approved"])
		)

		const countActs = (where: ReturnType<typeof and>) =>
			db
				.select({ n: count() })
				.from(registryActs)
				.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
				.where(where)

		const monthlyRows = await db
			.select({
				monthStart: sql<Date>`date_trunc('month', ${registryActs.executedAt})`,
				count: count(),
			})
			.from(registryActs)
			.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
			.where(and(visibilityWhere, gte(registryActs.executedAt, sixMonthsAgo)))
			.groupBy(sql`date_trunc('month', ${registryActs.executedAt})`)
			.orderBy(sql`date_trunc('month', ${registryActs.executedAt})`)

		const [totalRow, monthRow, pendingRow, syncedRow] = await Promise.all([
			countActs(visibilityWhere),
			countActs(and(visibilityWhere, gte(registryActs.executedAt, monthStart))),
			countActs(pendingScWhere),
			countActs(syncedWhere),
		])

		const currentBookLabel = new Intl.DateTimeFormat("en-US", {
			month: "long",
			year: "numeric",
		}).format(now)

		const actsByMonth = buildLastSixMonthsActCounts(now, monthlyRows)

		return {
			totalActs: Number(totalRow[0]?.n ?? 0),
			actsThisMonth: Number(monthRow[0]?.n ?? 0),
			pendingScSync: Number(pendingRow[0]?.n ?? 0),
			currentBookLabel,
			actsByMonth,
			scSyncBreakdown: {
				synced: Number(syncedRow[0]?.n ?? 0),
				pending: Number(pendingRow[0]?.n ?? 0),
			},
		}
	}

	private async attachPurposeOfNotarization(acts: RegistryAct[]): Promise<RegistryAct[]> {
		const appointmentIds = [
			...new Set(acts.map(act => act.appointmentId).filter((id): id is string => Boolean(id))),
		]
		if (appointmentIds.length === 0) {
			return acts.map(act => ({ ...act, purposeOfNotarization: null }))
		}

		const appointmentRows = await db
			.select({
				id: appointments.id,
				parentAppointmentId: appointments.parentAppointmentId,
			})
			.from(appointments)
			.where(inArray(appointments.id, appointmentIds))
		const linkIds = [
			...new Set([
				...appointmentIds,
				...appointmentRows
					.map(row => row.parentAppointmentId)
					.filter((id): id is string => Boolean(id)),
			]),
		]

		const documentFileIds = [
			...new Set(
				acts.map(act => act.documentFileObjectId).filter((id): id is string => Boolean(id))
			),
		]
		const [reviews, fileHashes, appointmentDocumentRows] = await Promise.all([
			db
				.select({
					reviewRequestId: documentReviewRequests.id,
					approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
					quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
				})
				.from(documentReviewRequests)
				.where(
					or(
						inArray(documentReviewRequests.approvedAppointmentId, linkIds),
						inArray(documentReviewRequests.quoteAppointmentId, linkIds)
					)
				),
			documentFileIds.length === 0
				? Promise.resolve([])
				: db
						.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
						.from(fileObjects)
						.where(inArray(fileObjects.id, documentFileIds)),
			db
				.select({
					appointmentId: appointmentDocuments.appointmentId,
					fileObjectId: appointmentDocuments.fileObjectId,
					displayName: appointmentDocuments.displayName,
				})
				.from(appointmentDocuments)
				.where(inArray(appointmentDocuments.appointmentId, linkIds)),
		])

		const reviewIds = reviews.map(review => review.reviewRequestId)
		const reviewFiles =
			reviewIds.length === 0
				? []
				: await db
						.select({
							reviewRequestId: documentReviewRequestFiles.reviewRequestId,
							fileObjectId: documentReviewRequestFiles.fileObjectId,
							displayName: documentReviewRequestFiles.displayName,
							purposeOfNotarization: documentReviewRequestFiles.purposeOfNotarization,
							sha256: fileObjects.sha256,
						})
						.from(documentReviewRequestFiles)
						.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
						.where(
							and(
								inArray(documentReviewRequestFiles.reviewRequestId, reviewIds),
								isNull(documentReviewRequestFiles.removedAt)
							)
						)

		const purposes = resolvePurposesOfNotarization({
			acts: acts.map(act => ({
				id: act.id,
				appointmentId: act.appointmentId,
				documentFileObjectId: act.documentFileObjectId,
			})),
			appointments: appointmentRows,
			reviews,
			reviewFiles,
			appointmentDocuments: appointmentDocumentRows,
			fileHashes,
		})

		return acts.map(act => ({
			...act,
			purposeOfNotarization: purposes.get(act.id) ?? null,
		}))
	}

	private async attachEnbAccessRequests(
		enpUserId: string,
		acts: RegistryAct[]
	): Promise<RegistryAct[]> {
		const requests = await this.listEnbAccessRequests(enpUserId)
		const byActId = new Map<string, EnbAccessRequest[]>()
		const byDocumentKey = new Map<string, EnbAccessRequest[]>()

		for (const req of requests) {
			if (req.registryActId) {
				const list = byActId.get(req.registryActId) ?? []
				list.push(req)
				byActId.set(req.registryActId, list)
			}
			if (req.appointmentId && req.documentFileObjectId) {
				const key = `${req.appointmentId}:${req.documentFileObjectId}`
				const list = byDocumentKey.get(key) ?? []
				list.push(req)
				byDocumentKey.set(key, list)
			}
		}

		return acts.map(act => {
			const linked = new Map<string, EnbAccessRequest>()
			for (const req of byActId.get(act.id) ?? []) linked.set(req.id, req)
			if (act.appointmentId && act.documentFileObjectId) {
				const key = `${act.appointmentId}:${act.documentFileObjectId}`
				for (const req of byDocumentKey.get(key) ?? []) linked.set(req.id, req)
			}
			return {
				...act,
				enbAccessRequests: [...linked.values()],
			}
		})
	}

	async findOneForEnp(enpUserId: string, id: string): Promise<RegistryAct> {
		const loaded = await this.loadActRowForEnp(enpUserId, id)
		await this.assertActVisibleInNotarialBookAsync(loaded.row)
		const act = withAppointmentPlace(
			rowToAct(loaded.row, loaded.sessionMode, loaded.appointmentPurpose),
			loaded.appointmentLocation
		)
		const [withSignatures] = await this.attachPrincipalEnbSignatures([act])
		const base = withSignatures ?? act
		const [withIen] = await this.attachIenNotarialAttestations([base])
		const enrichedBase = withIen ?? base
		const [withLocation] = await this.attachNotarizationLocations([enrichedBase])
		const withLocationBase = withLocation ?? enrichedBase
		const [withIdentity] = await resolvePartyIdentityEvidenceForActs(
			[withLocationBase],
			this.hypervergeKycLogs
		)
		const [withAccess] = await this.attachEnbAccessRequests(enpUserId, [
			withIdentity ?? withLocationBase,
		])
		const enriched = withAccess ?? withIdentity ?? withLocationBase
		const [withSigningMode] = await this.attachSigningModes([enriched])
		const withPassword = await this.attachDocumentPasswords([withSigningMode ?? enriched], {
			revealQsignPasswords: true,
		})
		return withPassword[0] ?? withSigningMode ?? enriched
	}

	/**
	 * DocOnChain passwords come from the project row as before. qsign seals carry their
	 * verification code here, and the password only when `revealQsignPasswords` is set:
	 * the stored copy is decrypted server-side for the ENP's own book, never for exports.
	 */
	private async attachDocumentPasswords(
		acts: RegistryAct[],
		options: { revealQsignPasswords: boolean }
	): Promise<RegistryAct[]> {
		const projectUuids = [
			...new Set(
				acts
					.map(a => a.doconchainProjectUuid?.trim())
					.filter((uuid): uuid is string => Boolean(uuid))
			),
		]
		const fileIds = [
			...new Set(
				acts.map(a => a.documentFileObjectId?.trim()).filter((id): id is string => Boolean(id))
			),
		]
		if (!projectUuids.length && !fileIds.length) return acts

		const passwordByProjectUuid = new Map<string, string>()
		const passwordByFileKey = new Map<string, string>()

		if (projectUuids.length) {
			const rows = await db
				.select({
					doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
					documentPassword: quicksignProjects.documentPassword,
				})
				.from(quicksignProjects)
				.where(inArray(quicksignProjects.doconchainProjectUuid, projectUuids))
				.orderBy(desc(quicksignProjects.createdAt))

			for (const row of rows) {
				const uuid = row.doconchainProjectUuid?.trim()
				const password = row.documentPassword?.trim()
				if (!uuid || !password || passwordByProjectUuid.has(uuid)) continue
				passwordByProjectUuid.set(uuid, password)
			}
		}

		if (fileIds.length) {
			const enpIds = [...new Set(acts.map(a => a.enpId))]
			const rows = await db
				.select({
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					enpUserId: quicksignProjects.enpUserId,
					documentPassword: quicksignProjects.documentPassword,
				})
				.from(quicksignProjects)
				.where(
					and(
						inArray(quicksignProjects.documentFileObjectId, fileIds),
						inArray(quicksignProjects.enpUserId, enpIds)
					)
				)
				.orderBy(desc(quicksignProjects.createdAt))

			for (const row of rows) {
				const fileId = row.documentFileObjectId?.trim()
				const password = row.documentPassword?.trim()
				if (!fileId || !password) continue
				const key = `${row.enpUserId}:${fileId}`
				if (!passwordByFileKey.has(key)) {
					passwordByFileKey.set(key, password)
				}
			}
		}

		const qsignAccessByFileKey = fileIds.length
			? await findQsignDocumentAccessForDocuments([...new Set(acts.map(a => a.enpId))], fileIds)
			: new Map<string, QsignDocumentAccessRow>()

		return acts.map(act => {
			const fileId = act.documentFileObjectId?.trim()
			const qsignAccess = fileId ? qsignAccessByFileKey.get(`${act.enpId}:${fileId}`) : undefined
			const withQsign: RegistryAct = qsignAccess
				? {
						...act,
						qsignVerificationCode: formatVerificationCode(qsignAccess.verificationCode),
						...(qsignAccess.revisionNumber > 0
							? { qsignRevisionNumber: qsignAccess.revisionNumber }
							: {}),
					}
				: act
			const projectUuid = act.doconchainProjectUuid?.trim()
			if (projectUuid) {
				const password = passwordByProjectUuid.get(projectUuid)
				if (password) return { ...withQsign, documentPassword: password }
			}
			if (fileId) {
				const password = passwordByFileKey.get(`${act.enpId}:${fileId}`)
				if (password) return { ...withQsign, documentPassword: password }
			}
			if (qsignAccess && options.revealQsignPasswords) {
				const password = revealQsignDocumentPassword(qsignAccess.passwordCiphertext)
				if (password) return { ...withQsign, documentPassword: password }
			}
			return withQsign
		})
	}

	private async attachSigningModes(acts: RegistryAct[]): Promise<RegistryAct[]> {
		const fileIds = [
			...new Set(
				acts.map(a => a.documentFileObjectId?.trim()).filter((id): id is string => Boolean(id))
			),
		]
		if (!fileIds.length) return acts

		const enpIds = [...new Set(acts.map(a => a.enpId))]
		const rows = await db
			.select({
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				enpUserId: quicksignProjects.enpUserId,
				signingMode: quicksignProjects.signingMode,
			})
			.from(quicksignProjects)
			.where(
				and(
					inArray(quicksignProjects.documentFileObjectId, fileIds),
					inArray(quicksignProjects.enpUserId, enpIds)
				)
			)
			.orderBy(desc(quicksignProjects.createdAt))

		const modeByKey = new Map<string, "live" | "pre_signed">()
		for (const row of rows) {
			const fileId = row.documentFileObjectId?.trim()
			if (!fileId || (row.signingMode !== "live" && row.signingMode !== "pre_signed")) continue
			const key = `${row.enpUserId}:${fileId}`
			if (!modeByKey.has(key)) {
				modeByKey.set(key, row.signingMode)
			}
		}

		const reviewRows = await db
			.select({
				fileObjectId: documentReviewRequestFiles.fileObjectId,
				signingMode: documentReviewRequestFiles.signingMode,
			})
			.from(documentReviewRequestFiles)
			.where(inArray(documentReviewRequestFiles.fileObjectId, fileIds))
		const reviewModeByFile = new Map<string, "live" | "pre_signed">()
		for (const row of reviewRows) {
			const fileId = row.fileObjectId?.trim()
			if (!fileId) continue
			const current = reviewModeByFile.get(fileId)
			if (current === "pre_signed") continue
			reviewModeByFile.set(fileId, row.signingMode === "pre_signed" ? "pre_signed" : "live")
		}

		return acts.map(act => {
			if (act.signingMode === "pre_signed" || act.signingMode === "live") return act
			const fileId = act.documentFileObjectId?.trim()
			if (!fileId) return { ...act, signingMode: "live" }
			const mode = modeByKey.get(`${act.enpId}:${fileId}`) ?? reviewModeByFile.get(fileId) ?? "live"
			return { ...act, signingMode: mode }
		})
	}

	private async attachNotarizationLocations(acts: RegistryAct[]): Promise<RegistryAct[]> {
		const withPartyPlaces = await this.attachPartySigningLocations(acts)
		const appointmentIds = withPartyPlaces
			.map(a => a.appointmentId)
			.filter((id): id is string => Boolean(id?.trim()))
		if (!appointmentIds.length) return withPartyPlaces

		const byAppointment = await resolveNotarizationLocationsForAppointments(appointmentIds)
		if (!byAppointment.size) return withPartyPlaces

		return withPartyPlaces.map(act => {
			if (!act.appointmentId) return act
			const notarizationLocation = byAppointment.get(act.appointmentId) ?? null
			if (!notarizationLocation) return act
			return { ...act, notarizationLocation }
		})
	}

	/** Client places of signing. A verified session location is attached separately and wins. */
	private async attachPartySigningLocations(acts: RegistryAct[]): Promise<RegistryAct[]> {
		const appointmentIds = [
			...new Set(acts.map(act => act.appointmentId).filter((id): id is string => Boolean(id))),
		]
		if (appointmentIds.length === 0) {
			return acts.map(act => ({ ...act, partySigningLocations: [], preSignedFacts: [] }))
		}

		const appointmentRows = await db
			.select({
				id: appointments.id,
				parentAppointmentId: appointments.parentAppointmentId,
			})
			.from(appointments)
			.where(inArray(appointments.id, appointmentIds))
		const linkIds = [
			...new Set([
				...appointmentIds,
				...appointmentRows
					.map(row => row.parentAppointmentId)
					.filter((id): id is string => Boolean(id)),
			]),
		]
		const documentFileIds = [
			...new Set(
				acts.map(act => act.documentFileObjectId).filter((id): id is string => Boolean(id))
			),
		]
		const [reviews, fileHashes, appointmentDocumentRows] = await Promise.all([
			db
				.select({
					reviewRequestId: documentReviewRequests.id,
					approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
					quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
				})
				.from(documentReviewRequests)
				.where(
					or(
						inArray(documentReviewRequests.approvedAppointmentId, linkIds),
						inArray(documentReviewRequests.quoteAppointmentId, linkIds)
					)
				),
			documentFileIds.length === 0
				? Promise.resolve([])
				: db
						.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
						.from(fileObjects)
						.where(inArray(fileObjects.id, documentFileIds)),
			db
				.select({
					appointmentId: appointmentDocuments.appointmentId,
					fileObjectId: appointmentDocuments.fileObjectId,
					displayName: appointmentDocuments.displayName,
				})
				.from(appointmentDocuments)
				.where(inArray(appointmentDocuments.appointmentId, linkIds)),
		])

		const reviewIds = reviews.map(review => review.reviewRequestId)
		const reviewFiles =
			reviewIds.length === 0
				? []
				: await db
						.select({
							reviewRequestId: documentReviewRequestFiles.reviewRequestId,
							fileObjectId: documentReviewRequestFiles.fileObjectId,
							displayName: documentReviewRequestFiles.displayName,
							purposeOfNotarization: documentReviewRequestFiles.purposeOfNotarization,
							sha256: fileObjects.sha256,
							clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
						})
						.from(documentReviewRequestFiles)
						.innerJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
						.where(
							and(
								inArray(documentReviewRequestFiles.reviewRequestId, reviewIds),
								isNull(documentReviewRequestFiles.removedAt)
							)
						)

		const locationInput = {
			acts: acts.map(act => ({
				id: act.id,
				appointmentId: act.appointmentId,
				documentFileObjectId: act.documentFileObjectId,
			})),
			appointments: appointmentRows,
			reviews,
			reviewFiles: reviewFiles.map(file => {
				const details = file.clientSigningDetails
				const parties = details?.parties ?? []
				// Pre-signed ledger lines only use parties that already signed (skip live to_sign).
				// Invited witnesses marked pre_signed keep their upload date/place here.
				const preSignedParties =
					details?.mode === "pre_signed"
						? parties.filter(party => party.signingStatus !== "to_sign")
						: []
				return {
					reviewRequestId: file.reviewRequestId,
					fileObjectId: file.fileObjectId,
					displayName: file.displayName,
					purposeOfNotarization: file.purposeOfNotarization,
					sha256: file.sha256,
					signedLocations: parties.map(party => party.signedLocation?.trim() ?? "").filter(Boolean),
					signedFacts: preSignedParties.map(party => ({
						signedAt: party.signedAt?.trim() || null,
						signedLocation: party.signedLocation?.trim() || null,
					})),
				}
			}),
			appointmentDocuments: appointmentDocumentRows,
			fileHashes,
		}
		const locations = resolvePartySigningLocations(locationInput)
		const preSignedFacts = resolvePreSignedFacts(locationInput)

		return acts.map(act => ({
			...act,
			partySigningLocations: locations.get(act.id) ?? [],
			preSignedFacts: preSignedFacts.get(act.id) ?? [],
		}))
	}

	private async attachPrincipalEnbSignatures(acts: RegistryAct[]): Promise<RegistryAct[]> {
		const actIds = acts.map(a => a.id)
		if (!actIds.length) return acts

		const sigRows = await db
			.select({
				registryActId: meetingEnbSignatureRequests.registryActId,
				signerName: meetingEnbSignatureRequests.signerName,
				signerRole: meetingEnbSignatureRequests.signerRole,
				signedAt: meetingEnbSignatureRequests.signedAt,
				signatureAcknowledgment: meetingEnbSignatureRequests.signatureAcknowledgment,
				signatureImageData: meetingEnbSignatureRequests.signatureImageData,
				status: meetingEnbSignatureRequests.status,
			})
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					inArray(meetingEnbSignatureRequests.registryActId, actIds),
					eq(meetingEnbSignatureRequests.status, "signed")
				)
			)
			.orderBy(asc(meetingEnbSignatureRequests.signedAt))

		const byAct = new Map<string, RegistryAct["principalEnbSignatures"]>()
		for (const row of sigRows) {
			if (!row.signedAt) continue
			const list = byAct.get(row.registryActId) ?? []
			list.push({
				signerName: row.signerName,
				signerRole: row.signerRole,
				signedAt: row.signedAt.toISOString(),
				signatureAcknowledgment: row.signatureAcknowledgment ?? null,
				signatureImageData: row.signatureImageData ?? null,
			})
			byAct.set(row.registryActId, list)
		}

		return acts.map(act => ({
			...act,
			principalEnbSignatures: byAct.get(act.id) ?? [],
		}))
	}

	private async attachIenNotarialAttestations(acts: RegistryAct[]): Promise<RegistryAct[]> {
		const appointmentIds = acts
			.map(a => a.appointmentId)
			.filter((id): id is string => Boolean(id?.trim()))
		if (!appointmentIds.length) {
			return acts.map(act => ({ ...act, ienNotarialAttestations: [] }))
		}

		const rows = await db
			.select({
				appointmentId: ienNotarialAttestations.appointmentId,
				documentFileObjectId: ienNotarialAttestations.documentFileObjectId,
				role: ienNotarialAttestations.role,
				signerName: ienNotarialAttestations.signerName,
				signerEmail: ienNotarialAttestations.signerEmail,
				confirmedAt: ienNotarialAttestations.confirmedAt,
				acknowledgmentText: ienNotarialAttestations.acknowledgmentText,
			})
			.from(ienNotarialAttestations)
			.where(inArray(ienNotarialAttestations.appointmentId, appointmentIds))
			.orderBy(asc(ienNotarialAttestations.confirmedAt))

		const byKey = new Map<string, RegistryAct["ienNotarialAttestations"]>()
		for (const row of rows) {
			if (!row.appointmentId) continue
			const key = `${row.appointmentId}:${row.documentFileObjectId}`
			const list = byKey.get(key) ?? []
			list.push({
				role: row.role,
				signerName: row.signerName?.trim() || row.signerEmail,
				signerEmail: row.signerEmail,
				confirmedAt: row.confirmedAt.toISOString(),
				acknowledgmentText: row.acknowledgmentText?.trim() || ienAttestationTextForRole(row.role),
			})
			byKey.set(key, list)
		}

		return acts.map(act => {
			if (!act.appointmentId || !act.documentFileObjectId) {
				return { ...act, ienNotarialAttestations: [] }
			}
			const key = `${act.appointmentId}:${act.documentFileObjectId}`
			return { ...act, ienNotarialAttestations: byKey.get(key) ?? [] }
		})
	}

	private async loadAppointmentStatusForAct(appointmentId: string | null): Promise<string | null> {
		if (!appointmentId) return null
		const [appt] = await db
			.select({ status: appointments.status })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		return appt?.status ?? null
	}

	private async assertActVisibleInNotarialBookAsync(
		row: typeof registryActs.$inferSelect
	): Promise<void> {
		if (!row.appointmentId) return
		const status = await this.loadAppointmentStatusForAct(row.appointmentId)
		if (status && status !== "ended" && status !== "cancelled") {
			throw new NotFoundException(`Registry act ${row.id} not found`)
		}
	}

	private async loadActRowForEnp(
		enpUserId: string,
		id: string
	): Promise<{
		row: typeof registryActs.$inferSelect
		sessionMode: "remote" | "in_person" | "hybrid" | null
		appointmentPurpose: string | null
		appointmentLocation: string | null
	}> {
		const [result] = await db
			.select({
				row: registryActs,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.description,
				appointmentLocation: appointments.location,
			})
			.from(registryActs)
			.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
			.where(and(eq(registryActs.id, id), eq(registryActs.enpUserId, enpUserId)))
			.limit(1)
		if (!result) throw new NotFoundException(`Registry act ${id} not found`)
		return {
			row: result.row,
			sessionMode: result.sessionMode ?? null,
			appointmentPurpose: result.appointmentPurpose ?? null,
			appointmentLocation: result.appointmentLocation?.trim() || null,
		}
	}

	/**
	 * Prefer a sealed package when duplicate QuickSign rows share an appointment/document
	 * (legacy pre-signed flows sometimes left an empty completed twin beside the sealed one).
	 */
	private quicksignProjectPreferSealedOrder() {
		return [
			sql`(${quicksignProjects.notarizedFileObjectId} is not null) desc`,
			desc(quicksignProjects.updatedAt),
			desc(quicksignProjects.createdAt),
		] as const
	}

	private async loadQuicksignProjectForDocument(
		enpUserId: string,
		documentFileObjectId: string,
		appointmentId?: string | null
	) {
		if (appointmentId) {
			const [byAppointmentDoc] = await db
				.select({
					id: quicksignProjects.id,
					doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
					status: quicksignProjects.status,
					notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					signingProvider: quicksignProjects.signingProvider,
				})
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, appointmentId),
						eq(quicksignProjects.documentFileObjectId, documentFileObjectId)
					)
				)
				.orderBy(...this.quicksignProjectPreferSealedOrder())
				.limit(1)
			if (byAppointmentDoc) return byAppointmentDoc

			const [byAppointment] = await db
				.select({
					id: quicksignProjects.id,
					doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
					status: quicksignProjects.status,
					notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					signingProvider: quicksignProjects.signingProvider,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.appointmentId, appointmentId))
				.orderBy(...this.quicksignProjectPreferSealedOrder())
				.limit(1)
			if (byAppointment?.documentFileObjectId === documentFileObjectId) return byAppointment
		}

		const [row] = await db
			.select({
				id: quicksignProjects.id,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				status: quicksignProjects.status,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentFileObjectId)
				)
			)
			.orderBy(...this.quicksignProjectPreferSealedOrder())
			.limit(1)
		return row
	}

	private async loadEnpEmail(enpUserId: string): Promise<string | null> {
		const [row] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		return row?.email?.trim() ?? null
	}

	private async resolveNotarizedPdfUrlForRegistryAct(
		enpUserId: string,
		documentFileObjectId: string,
		appointmentId?: string | null
	): Promise<string | null> {
		try {
			const qs = await this.loadQuicksignProjectForDocument(
				enpUserId,
				documentFileObjectId,
				appointmentId
			)
			if (sealedQsignPackageFileId(qs) && qs) {
				return `/api/v1/quicksign/${qs.id}/notarized-pdf`
			}
			if (qs?.signingProvider === "qsign") return null
			const projectUuid = qs?.doconchainProjectUuid?.trim()
			if (!projectUuid || qs?.status !== "completed") return null

			const enpEmail = await this.loadEnpEmail(enpUserId)
			if (!enpEmail) return null

			const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
			return await this.dc.fetchNotarizedPdfUrl({ token, projectUuid })
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Registry notarized PDF URL resolve failed: ${msg.slice(0, 240)}`)
			return null
		}
	}

	/**
	 * Fetches the sealed notarized PDF URL from DocOnChain and stores it on the act when found.
	 */
	async refreshActNotarizedDocument(
		enpUserId: string,
		actId: string
	): Promise<{ available: boolean; documentUrl: string | null; documentCode: string | null }> {
		const { row } = await this.loadActRowForEnp(enpUserId, actId)
		const parsed = parseRegistryActDescription(row.description)
		const documentFileObjectId = parsed.documentFileObjectId
		let documentCode = parsed.doconchainDocumentCode

		if (!documentFileObjectId) {
			return {
				available: Boolean(row.documentUrl?.trim()),
				documentUrl: row.documentUrl ?? null,
				documentCode,
			}
		}

		const qs = await this.loadQuicksignProjectForDocument(
			enpUserId,
			documentFileObjectId,
			row.appointmentId
		)
		const projectUuid = qs?.doconchainProjectUuid?.trim() || parsed.doconchainProjectUuid?.trim()

		if (!documentCode && projectUuid) {
			const enpEmail = await this.loadEnpEmail(enpUserId)
			if (enpEmail) {
				try {
					const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
					documentCode = await this.dc.fetchVaultDocumentCode({ token, projectUuid })
					if (documentCode) {
						const now = new Date()
						await db
							.update(registryActs)
							.set({
								description: mergeDocumentCodeIntoDescription(row.description, documentCode),
								updatedAt: now,
							})
							.where(eq(registryActs.id, actId))
						this.scheduleEnbBackup(actId)
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.debug(
						`Registry refresh: vault document code failed for act ${actId.slice(0, 8)}… — ${msg.slice(0, 120)}`
					)
				}
			}
		}

		if (qs?.notarizedFileObjectId) {
			return { available: true, documentUrl: row.documentUrl ?? null, documentCode }
		}
		if (qs?.id) {
			this.notarizedArchive.scheduleArchiveToS3(qs.id)
		}

		if (row.documentUrl?.trim()) {
			return { available: true, documentUrl: row.documentUrl, documentCode }
		}

		const url = await this.resolveNotarizedPdfUrlForRegistryAct(
			enpUserId,
			documentFileObjectId,
			row.appointmentId
		)
		if (!url) {
			return { available: false, documentUrl: null, documentCode }
		}

		const now = new Date()
		await db
			.update(registryActs)
			.set({ documentUrl: url, updatedAt: now })
			.where(eq(registryActs.id, actId))
		this.scheduleEnbBackup(actId)

		return { available: true, documentUrl: url, documentCode }
	}

	async streamActNotarizedPdf(
		enpUserId: string,
		actId: string,
		res: Response,
		opts?: { download?: boolean; accessChannel?: "enb" | "compliance" }
	): Promise<void> {
		const { row } = await this.loadActRowForEnp(enpUserId, actId)
		await this.assertActVisibleInNotarialBookAsync(row)
		this.assertStorageAllowsPdfAccess(row)
		const documentFileObjectId = parseRegistryActDescription(row.description).documentFileObjectId
		if (!documentFileObjectId) {
			throw new BadRequestException(
				"This registry entry has no linked meeting document for DocOnChain"
			)
		}

		const qs = await this.loadQuicksignProjectForDocument(
			enpUserId,
			documentFileObjectId,
			row.appointmentId
		)
		if (!qs || (qs.signingProvider !== "qsign" && !qs.doconchainProjectUuid?.trim())) {
			throw new BadRequestException("DocOnChain project is required")
		}

		await this.notarizedArchive.streamQuicksignNotarizedPdf(qs.id, res, {
			download: opts?.download === true,
			registryResolve: true,
			accessChannel: opts?.accessChannel ?? "enb",
		})
	}

	async streamActIntegratedNotarizedBundle(
		enpUserId: string,
		actId: string,
		res: Response,
		opts?: { download?: boolean; allowPasswordDecrypt?: boolean }
	): Promise<void> {
		const { row } = await this.loadActRowForEnp(enpUserId, actId)
		await this.assertActVisibleInNotarialBookAsync(row)
		this.assertStorageAllowsPdfAccess(row)
		const parsed = parseRegistryActDescription(row.description)
		if (!parsed.documentFileObjectId) {
			throw new BadRequestException(
				"This registry entry has no linked meeting document for DocOnChain"
			)
		}

		const qs = await this.loadQuicksignProjectForDocument(
			enpUserId,
			parsed.documentFileObjectId,
			row.appointmentId
		)
		if (!qs?.id) {
			throw new BadRequestException("QuickSign project is required")
		}
		if (
			qs.signingProvider !== "qsign" &&
			!qs.doconchainProjectUuid?.trim() &&
			parsed.signingMode !== "pre_signed"
		) {
			throw new BadRequestException("DocOnChain project is required")
		}

		await this.notarizedArchive.streamQuicksignIntegratedNotarizedBundle(qs.id, res, {
			download: opts?.download === true,
			actNumber: row.actNumber,
			documentCode: parsed.doconchainDocumentCode,
			title: row.title,
			allowPasswordDecrypt: opts?.allowPasswordDecrypt === true,
		})
	}

	private assertStorageAllowsPdfAccess(row: typeof registryActs.$inferSelect): void {
		if (!isRegistryStorageExpired(row.storageExpiresAt)) return
		throw new ForbiddenException(registryStorageExpiredHttpBody())
	}

	/**
	 * Extend ENB PDF access by 1 year for 1 ENP token.
	 * Extends from max(now, current storageExpiresAt).
	 */
	async upgradeStorage(enpUserId: string, actId: string): Promise<RegistryAct> {
		const insufficientMsg = `Buy at least ${STORAGE_UPGRADE_TOKENS} token (₱${TOKEN_PHP_PER_TOKEN}) to upgrade storage by 1 year.`

		const [current] = await db
			.select()
			.from(registryActs)
			.where(and(eq(registryActs.id, actId), eq(registryActs.enpUserId, enpUserId)))
			.limit(1)
		if (!current) throw new NotFoundException("Registry act not found")
		await this.assertActVisibleInNotarialBookAsync(current)
		const { ensureClientPersonalSubOrgId: ensurePersonalWorkspace } =
			await import("@/common/session/resolve-user-workspace")
		const walletWorkspaceSubOrgId = await ensurePersonalWorkspace(enpUserId)
		const plan = await this.tokens.prepareEnpSpend({
			userId: enpUserId,
			workspaceSubOrgId: walletWorkspaceSubOrgId,
			tokens: STORAGE_UPGRADE_TOKENS,
			referenceId: `${actId}:${current.storageExpiresAt?.toISOString() ?? "none"}`,
			entryType: "storage_upgrade",
		})
		const { redeem: rawRedeem, fromBonus } = plan
		const redeem: SessionQreditRedeem | null = rawRedeem

		const result = await db.transaction(async tx => {
			const [row] = await tx
				.select()
				.from(registryActs)
				.where(and(eq(registryActs.id, actId), eq(registryActs.enpUserId, enpUserId)))
				.limit(1)
			if (!row) throw new NotFoundException("Registry act not found")
			await this.assertActVisibleInNotarialBookAsync(row)

			const now = new Date()
			const nextExpiry = extendStorageExpiresAt(row.storageExpiresAt, now)

			const workspaceSubOrgId = walletWorkspaceSubOrgId

			const debited = await this.tokens.applyEnpSpendTx(tx, plan, {
				userId: enpUserId,
				workspaceSubOrgId,
				tokens: STORAGE_UPGRADE_TOKENS,
				now,
			})
			if (!debited) {
				throw new ForbiddenException(
					plan.postpaid
						? "This storage upgrade would pass your postpaid Qredit limit. Buy Qredits or pay your open statement, then try again."
						: insufficientMsg
				)
			}

			await tx.insert(clientTokenLedger).values({
				userId: enpUserId,
				workspaceSubOrgId,
				amountTokens: -STORAGE_UPGRADE_TOKENS,
				balanceAfterTokens: debited.availableTokens,
				entryType: "storage_upgrade" satisfies ClientTokenLedgerEntryType,
				postpaidTokens: debited.postpaidTokens,
				metadata: {
					registryActId: actId,
					years: 1,
					bonusTokensUsed: fromBonus,
					...(plan.postpaid
						? {
								billing: "postpaid",
								debitedFromBalance: debited.debitedFromBalance,
								postpaidTokens: debited.postpaidTokens,
							}
						: {}),
					...billerooRedeemLedgerMetadata(redeem),
				},
				createdAt: now,
			})

			const [updated] = await tx
				.update(registryActs)
				.set({ storageExpiresAt: nextExpiry, updatedAt: now })
				.where(eq(registryActs.id, actId))
				.returning()
			if (!updated) throw new NotFoundException("Failed to upgrade storage")

			return {
				row: updated,
				availableTokens: debited.availableTokens,
				tokenDebt: debited.tokenDebt,
			}
		})

		if (plan.postpaid) {
			await this.tokens.emitWalletBalance(enpUserId, walletWorkspaceSubOrgId, {
				registryActId: actId,
			})
		} else {
			this.events.emitToUser(enpUserId, "tokens:balance-updated", {
				availableTokens: result.availableTokens,
				tokenDebt: result.tokenDebt,
				registryActId: actId,
			})
		}
		if (redeem) {
			void this.tokens.syncWalletWithBilleroo(enpUserId, walletWorkspaceSubOrgId, { fresh: true })
		}
		this.scheduleEnbBackup(result.row.id)

		const sessionMode = await this.loadSessionModeForAct(result.row.appointmentId)
		const appointmentPurpose = await this.loadAppointmentPurposeForAct(result.row.appointmentId)
		const appointmentLocation = await this.loadAppointmentLocationForAct(result.row.appointmentId)
		return withAppointmentPlace(
			rowToAct(result.row, sessionMode, appointmentPurpose),
			appointmentLocation
		)
	}

	private async backfillMissingEntryNumbers(
		rows: (typeof registryActs.$inferSelect)[]
	): Promise<void> {
		if (rows.length === 0) return
		const now = new Date()
		for (const row of rows) {
			const entryNumber = formatEnbEntryNumber({
				actNumber: row.actNumber,
				pageNo: row.pageNo,
				executedAt: row.executedAt,
			})
			await db
				.update(registryActs)
				.set({ entryNumber, updatedAt: now })
				.where(eq(registryActs.id, row.id))
			this.scheduleEnbBackup(row.id)
		}
	}

	private registryEnbFields(args: {
		actNumber: string
		pageNo: string
		executedAt: Date
		completionStatus?: "completed" | "incomplete" | "void"
		incompleteReason?: string | null
		incompleteCircumstances?: string | null
	}) {
		return {
			entryNumber: formatEnbEntryNumber({
				actNumber: args.actNumber,
				pageNo: args.pageNo,
				executedAt: args.executedAt,
			}),
			completionStatus: args.completionStatus ?? ("completed" as const),
			incompleteReason: args.incompleteReason ?? null,
			incompleteCircumstances: args.incompleteCircumstances ?? null,
		}
	}

	/**
	 * Entry, act, book, and page for a new registry act.
	 * A number locked on the document's eDST receipt is used as-is so the notarial book
	 * matches what the ENP copied. Otherwise the next free book entry is allocated.
	 */
	private async fieldsForDocumentAct(args: {
		enpUserId: string
		fileObjectId: string
		executedAt: Date
		completionStatus?: "completed" | "incomplete" | "void"
		incompleteReason?: string | null
	}) {
		const locked = await lookupLockedEdstEntryNumber(args.enpUserId, args.fileObjectId)
		const fromLock = locked ? registryFieldsFromEntryNumber(locked) : null
		if (fromLock) {
			return {
				...fromLock,
				completionStatus: args.completionStatus ?? ("completed" as const),
				incompleteReason: args.incompleteReason ?? null,
				incompleteCircumstances: null,
			}
		}

		const actNumber = await this.nextActNumber(args.enpUserId)
		const bookNo = this.resolveEnbBookNo(args.executedAt)
		const pageNo = this.formatEnbPageNo(await this.nextEnbPageNo(args.enpUserId, args.executedAt))
		return {
			actNumber,
			bookNo,
			pageNo,
			...this.registryEnbFields({
				actNumber,
				pageNo,
				executedAt: args.executedAt,
				completionStatus: args.completionStatus,
				incompleteReason: args.incompleteReason,
			}),
		}
	}

	private async nextActNumber(enpUserId: string): Promise<string> {
		const now = new Date()
		const cursor = await loadAllocationCursor(enpUserId, now)
		const [slot] = allocateEnbEntries(cursor, 1, now)
		const { year } = manilaYearMonth(now)
		return slot?.actNumber ?? `ACT-${year}-001`
	}

	/** Monthly ENB: book 1 = January … book 12 = December (one book submitted per month). */
	private resolveEnbBookNo(referenceDate: Date): string {
		return String(manilaYearMonth(referenceDate).month)
	}

	private parsePageNumber(pageNo: string | null | undefined): number {
		const digits = (pageNo ?? "").replace(/\D/g, "")
		const n = Number.parseInt(digits, 10)
		return Number.isFinite(n) && n > 0 ? n : 0
	}

	/** Next page in the ENP's monthly book, skipping pages locked on unsaved-to-act eDST receipts. */
	private async nextEnbPageNo(
		enpUserId: string,
		referenceDate: Date,
		reserveCount = 1
	): Promise<number> {
		const cursor = await loadAllocationCursor(enpUserId, referenceDate)
		return cursor.maxPage + reserveCount
	}

	private formatEnbPageNo(page: number): string {
		return String(Math.max(1, page))
	}

	/** Assign book/page to legacy rows so compliance ENB and SC export stay consistent. */
	private async backfillMissingEnbBookPages(
		enpUserId: string,
		_referenceDate: Date
	): Promise<void> {
		const rows = await db
			.select({
				id: registryActs.id,
				bookNo: registryActs.bookNo,
				pageNo: registryActs.pageNo,
				executedAt: registryActs.executedAt,
			})
			.from(registryActs)
			.where(eq(registryActs.enpUserId, enpUserId))
			.orderBy(asc(registryActs.executedAt), asc(registryActs.createdAt))

		const runningByMonth = new Map<string, number>()
		let updated = 0

		for (const row of rows) {
			const hasBook = Boolean(row.bookNo?.trim())
			const hasPage = Boolean(row.pageNo?.trim())
			const executedAt = row.executedAt instanceof Date ? row.executedAt : new Date(row.executedAt)
			const monthKey = manilaBookYearKey(executedAt)
			const bookNo = this.resolveEnbBookNo(executedAt)

			if (hasBook && hasPage) {
				const page = this.parsePageNumber(row.pageNo)
				runningByMonth.set(monthKey, Math.max(runningByMonth.get(monthKey) ?? 0, page))
				const storedBook = Number(row.bookNo?.trim())
				const validMonthlyBook = Number.isInteger(storedBook) && storedBook >= 1 && storedBook <= 12
				// Only repair out-of-range books; valid ones already match their entry number and page.
				if (!validMonthlyBook) {
					await db
						.update(registryActs)
						.set({ bookNo, updatedAt: new Date() })
						.where(eq(registryActs.id, row.id))
					this.scheduleEnbBackup(row.id)
					updated++
				}
				continue
			}

			const next = (runningByMonth.get(monthKey) ?? 0) + 1
			runningByMonth.set(monthKey, next)
			const pageNo = this.formatEnbPageNo(next)
			await db
				.update(registryActs)
				.set({ bookNo, pageNo, updatedAt: new Date() })
				.where(eq(registryActs.id, row.id))
			this.scheduleEnbBackup(row.id)
			updated++
		}

		if (updated > 0) {
			this.log.log(
				`Backfilled ENB book/page for ${updated} registry act(s) (ENP ${enpUserId.slice(0, 8)}…)`
			)
		}
	}

	async create(enpUserId: string, data: CreateRegistryAct): Promise<RegistryAct> {
		const govId = await assertGovernmentIdAllowsNotarialActs(enpUserId)
		if (!govId.ok) {
			throw new ForbiddenException(govId.detail)
		}
		const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
		if (!commission.ok) {
			throw new ForbiddenException(commission.detail)
		}
		const executedAt = new Date(data.executedAt)
		const now = new Date()
		const actNumber = await this.nextActNumber(enpUserId)
		const bookNo = this.resolveEnbBookNo(executedAt)
		const pageNo = this.formatEnbPageNo(await this.nextEnbPageNo(enpUserId, executedAt))
		const enbFields = this.registryEnbFields({ actNumber, pageNo, executedAt })
		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: null,
				actNumber,
				actType: data.actType,
				title: data.title,
				parties: data.parties,
				executedAt,
				documentUrl: data.documentUrl ?? null,
				bookNo,
				pageNo,
				feePhp: null,
				description: null,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				scEnvironment: null,
				storageExpiresAt: computeInitialStorageExpiresAt(executedAt),
				...enbFields,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to create registry act")
		this.scheduleEnbBackup(row.id)
		void this.tryScSyncRegistryActAfterInsert(enpUserId, row.id)
		const sessionMode = await this.loadSessionModeForAct(row.appointmentId)
		const appointmentPurpose = await this.loadAppointmentPurposeForAct(row.appointmentId)
		const appointmentLocation = await this.loadAppointmentLocationForAct(row.appointmentId)
		return withAppointmentPlace(rowToAct(row, sessionMode, appointmentPurpose), appointmentLocation)
	}

	private async resolveAppointmentId(
		enpUserId: string,
		appointmentId: string | undefined
	): Promise<string | null> {
		if (!appointmentId?.trim()) return null
		const [appt] = await db
			.select({ id: appointments.id, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId.trim()))
			.limit(1)
		if (!appt) return null
		if (appt.enpUserId !== enpUserId) {
			throw new ForbiddenException("Appointment does not belong to this notary")
		}
		return appt.id
	}

	async finalizeSessionDraft(
		enpUserId: string,
		input: FinalizeSessionDraftInput
	): Promise<RegistryAct> {
		// Inserts a notarial act exactly like `create`, so it carries the same gate.
		// The meeting flow already asserts these before notarizing, but this handler
		// is reachable directly over the API — an ENP whose commission expired or was
		// revoked must not be able to record an act.
		const govId = await assertGovernmentIdAllowsNotarialActs(enpUserId)
		if (!govId.ok) {
			throw new ForbiddenException(govId.detail)
		}
		const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
		if (!commission.ok) {
			throw new ForbiddenException(commission.detail)
		}
		const linkedAppointmentId = await this.resolveAppointmentId(enpUserId, input.appointmentId)
		const actType = mapNotarizationLabelToActType(input.draft.notarizationType)
		const parties = parsePartiesLine(input.draft.parties)
		const feeNum = Number.parseInt(input.draft.fee, 10)
		const feePhp = Number.isFinite(feeNum) ? feeNum : null
		const now = new Date()
		const actNumber = await this.nextActNumber(enpUserId)
		const desc = input.draft.description?.trim() || null
		const draftPage = input.draft.pageNo.trim()
		const bookNo = this.resolveEnbBookNo(now)
		const pageNo = draftPage || this.formatEnbPageNo(await this.nextEnbPageNo(enpUserId, now))
		const enbFields = this.registryEnbFields({ actNumber, pageNo, executedAt: now })

		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: linkedAppointmentId,
				actNumber,
				actType,
				title: input.draft.documentTitle,
				parties,
				executedAt: now,
				documentUrl: null,
				bookNo,
				pageNo,
				feePhp,
				description: desc,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				scEnvironment: null,
				storageExpiresAt: computeInitialStorageExpiresAt(now),
				...enbFields,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to finalize draft")
		this.scheduleEnbBackup(row.id)
		// Acts tied to a still-running session reach the book (and SC) once it ends, via the sweep.
		if (
			!row.appointmentId ||
			(await this.loadAppointmentStatusForAct(row.appointmentId)) === "ended"
		) {
			void this.tryScSyncRegistryActAfterInsert(enpUserId, row.id)
		}
		const sessionMode = await this.loadSessionModeForAct(row.appointmentId)
		const appointmentPurpose = await this.loadAppointmentPurposeForAct(row.appointmentId)
		const appointmentLocation = await this.loadAppointmentLocationForAct(row.appointmentId)
		return withAppointmentPlace(rowToAct(row, sessionMode, appointmentPurpose), appointmentLocation)
	}

	private async loadEnpCredentialsForScSync(enpUserId: string) {
		const [row] = await db
			.select({
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!row) return null

		return {
			npn: row.npnCommissionNo?.trim() ?? "",
			rollNumber: row.rollNo?.trim() ?? "",
			notaryFacilityNumber: env.SUPREME_COURT_NFN?.trim() ?? "",
		}
	}

	/** Complete SC addresses keyed by user id (client profile first, then ENP profile). */
	private async loadScAddressesByUserId(userIds: string[]): Promise<Map<string, ScAddress>> {
		const ids = [...new Set(userIds.filter(Boolean))]
		const out = new Map<string, ScAddress>()
		if (ids.length === 0) return out

		const rows = await db
			.select({
				userId: users.id,
				clientHomeStreet: clientProfiles.homeStreet,
				clientBarangay: clientProfiles.barangay,
				clientCityProvince: clientProfiles.cityProvince,
				enpHomeStreet: enpProfiles.homeStreet,
				enpBarangay: enpProfiles.barangay,
				enpCityProvince: enpProfiles.cityProvince,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(inArray(users.id, ids))

		const partial = (homeStreet: string | null, barangay: string | null, city: string | null) => {
			const address = {
				homeStreet: homeStreet?.trim() ?? "",
				barangay: barangay?.trim() ?? "",
				cityProvince: city?.trim() ?? "",
			}
			return address.homeStreet || address.barangay || address.cityProvince ? address : null
		}

		for (const r of rows) {
			const address =
				scAddressFromProfile({
					homeStreet: r.clientHomeStreet,
					barangay: r.clientBarangay,
					cityProvince: r.clientCityProvince,
				}) ??
				scAddressFromProfile({
					homeStreet: r.enpHomeStreet,
					barangay: r.enpBarangay,
					cityProvince: r.enpCityProvince,
				}) ??
				partial(r.clientHomeStreet, r.clientBarangay, r.clientCityProvince) ??
				partial(r.enpHomeStreet, r.enpBarangay, r.enpCityProvince)
			if (address) out.set(r.userId, address)
		}
		return out
	}

	/**
	 * Fills each principal/witness address from their current profile. Older acts only stored
	 * `{ name, role }`, so user ids are recovered from email or the act's session signers by name.
	 */
	private async resolveScPartiesForAct(
		row: typeof registryActs.$inferSelect
	): Promise<RegistryActParty[]> {
		const parties = (row.parties ?? []).map(p => ({ ...p }))
		const needsAddress = parties.filter(
			p => !/\bnotary\b/i.test(p.role) && !isCompleteScAddress(p.address)
		)
		if (needsAddress.length === 0) return parties

		const normName = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ")

		const emails = needsAddress
			.filter(p => !p.userId && p.email?.trim())
			.map(p => p.email!.trim().toLowerCase())
		const emailUsers =
			emails.length > 0
				? await db
						.select({ id: users.id, email: users.email })
						.from(users)
						.where(inArray(sql`lower(${users.email})`, emails))
				: []
		const userIdByEmail = new Map(emailUsers.map(u => [u.email.trim().toLowerCase(), u.id]))

		const userIdByName = new Map<string, string>()
		if (needsAddress.some(p => !p.userId && !p.email)) {
			const enbSigners = await db
				.select({
					userId: meetingEnbSignatureRequests.signerUserId,
					name: meetingEnbSignatureRequests.signerName,
				})
				.from(meetingEnbSignatureRequests)
				.where(eq(meetingEnbSignatureRequests.registryActId, row.id))
			for (const s of enbSigners) userIdByName.set(normName(s.name), s.userId)

			if (row.appointmentId) {
				const sessionSigners = await db
					.select({
						userId: meetingSignatureRequests.signerUserId,
						clientFirst: clientProfiles.firstName,
						clientLast: clientProfiles.lastName,
						enpFirst: enpProfiles.firstName,
						enpLast: enpProfiles.lastName,
					})
					.from(meetingSignatureRequests)
					.leftJoin(
						clientProfiles,
						eq(clientProfiles.userId, meetingSignatureRequests.signerUserId)
					)
					.leftJoin(enpProfiles, eq(enpProfiles.userId, meetingSignatureRequests.signerUserId))
					.where(eq(meetingSignatureRequests.appointmentId, row.appointmentId))
				for (const s of sessionSigners) {
					for (const [first, last] of [
						[s.clientFirst, s.clientLast],
						[s.enpFirst, s.enpLast],
					]) {
						if (first && last) {
							const key = normName(`${first} ${last}`)
							if (!userIdByName.has(key)) userIdByName.set(key, s.userId)
						}
					}
				}
			}
		}

		for (const p of needsAddress) {
			p.userId =
				p.userId ??
				(p.email ? userIdByEmail.get(p.email.trim().toLowerCase()) : undefined) ??
				userIdByName.get(normName(p.name)) ??
				null
		}

		const addresses = await this.loadScAddressesByUserId(
			needsAddress.map(p => p.userId).filter((id): id is string => Boolean(id))
		)
		for (const p of needsAddress) {
			if (p.userId && addresses.has(p.userId)) p.address = addresses.get(p.userId)
		}
		return parties
	}

	private scUploadColumns(
		upload: ScUploadOutcome | undefined,
		now: Date,
		/** T-015: a corrected copy's upload; a failure reads `reupload_failed`. */
		reupload = false
	) {
		if (reupload && upload && upload.status !== "uploaded") {
			return {
				scUploadStatus: "reupload_failed" as const,
				scUploadError:
					upload.status === "missing_pdf"
						? "The corrected notarized PDF was not available when re-uploading to the Supreme Court."
						: upload.error,
			}
		}
		if (!upload) {
			return { scUploadStatus: null, scUploadError: null }
		}
		if (upload.status === "uploaded") {
			return {
				scUploadStatus: "uploaded" as const,
				scUploadError: null,
				scUploadedAt: now,
				scUploadedFileKeys: upload.fileKeys,
			}
		}
		if (upload.status === "missing_pdf") {
			return {
				scUploadStatus: "missing_pdf" as const,
				scUploadError: "Notarized PDF was not available when syncing to the Supreme Court.",
			}
		}
		return { scUploadStatus: "failed" as const, scUploadError: upload.error }
	}

	/** Saves an SC submit result (registry record + document upload) on the act row. */
	private async persistScSubmitResult(
		actId: string,
		submit: ScRegistrySubmitResult,
		parties: RegistryActParty[]
	): Promise<void> {
		const now = new Date()
		if (!submit.ok) {
			await db
				.update(registryActs)
				.set({
					scStatus: "sync_failed",
					scRejectionReason: submit.error ?? "Supreme Court sync rejected submission",
					updatedAt: now,
				})
				.where(eq(registryActs.id, actId))
			this.scheduleEnbBackup(actId)
			return
		}

		await db
			.update(registryActs)
			.set({
				scStatus: submit.stub ? "pending_review" : "synced",
				scSubmittedAt: now,
				scSyncedAt: submit.stub ? null : now,
				scExternalRef: submit.externalReference ?? submit.nrid ?? null,
				scEnvironment: submit.stub ? "stub" : supremeCourtEnvironment(),
				scRejectionReason: submit.stub
					? "Stub sync — configure SUPREME_COURT_* env vars for live SC API"
					: null,
				parties,
				...this.scUploadColumns(submit.upload, now),
				updatedAt: now,
			})
			.where(eq(registryActs.id, actId))
		this.scheduleEnbBackup(actId)
	}

	/** Upload-only retry for an act SC already registered; returns an error message on failure. */
	private async retryScDocumentUpload(
		enpUserId: string,
		row: typeof registryActs.$inferSelect,
		meetingDocumentType: string | null
	): Promise<string | null> {
		const nrn = row.scExternalRef?.split("|")[1]?.trim()
		if (!nrn) return "Supreme Court registry number (NRN) is missing for this act."

		const pdf = await this.loadPdfBytesForRegistryAct(enpUserId, row)
		const upload = await this.scRegistry.uploadActDocument({
			nrn,
			actType: scActTypeForRegistryRow(row.actType, meetingDocumentType),
			pdf,
		})
		const now = new Date()
		const reupload = isScReuploadStatus(row.scUploadStatus)
		const uploadColumns = this.scUploadColumns(upload, now, reupload)
		// Upload-only retry can leave `sync_failed` after a later error; restore synced once the
		// PDF lands so monthly `pendingSyncCount` and raw DB status match the live NRN.
		const restoreSynced =
			upload.status === "uploaded" && hasLiveScExternalRef(row.scExternalRef)
				? { scStatus: "synced" as const, scRejectionReason: null }
				: {}
		// T-015: never clobber a newer `reupload_pending` from revision N+1 (CAS on updated_at).
		const written = await writeScUploadOutcome(
			db,
			row,
			{ ...uploadColumns, ...restoreSynced, updatedAt: now },
			{ compareAndSwap: reupload }
		)
		if (!written) {
			this.log.debug(`SC re-upload outcome for act ${row.id} skipped: a newer revision is queued`)
			return null
		}
		this.scheduleEnbBackup(row.id)

		if (upload.status === "uploaded") return null
		if (upload.status === "missing_pdf") return "Notarized PDF is not available yet."
		return upload.error
	}

	/**
	 * T-015: re-upload a corrected copy to the Supreme Court now (publish kicks it best-effort; the
	 * Super Admin Retry button calls it explicitly). Only acts flagged `reupload_pending` or
	 * `reupload_failed` are touched; the sweep retries anything left.
	 */
	async reuploadCorrectedActDocuments(
		actIds: readonly string[]
	): Promise<{ started: boolean; message: string }> {
		if (actIds.length === 0) {
			return { started: false, message: "This document has no Supreme Court re-upload waiting." }
		}
		if (!this.scRegistry.isConfigured()) {
			return {
				started: false,
				message: "The Supreme Court connection isn't configured; the re-upload stays queued.",
			}
		}
		const rows = await db
			.select({
				id: registryActs.id,
				enpUserId: registryActs.enpUserId,
				scUploadStatus: registryActs.scUploadStatus,
			})
			.from(registryActs)
			.where(inArray(registryActs.id, [...actIds]))
		const pending = rows.filter(row => isScReuploadStatus(row.scUploadStatus))
		if (pending.length === 0) {
			return { started: false, message: "This document has no Supreme Court re-upload waiting." }
		}
		const errors: string[] = []
		for (const row of pending) {
			const enpCreds = await this.loadEnpCredentialsForScSync(row.enpUserId)
			if (!enpCreds?.rollNumber || !enpCreds.npn) {
				errors.push("The ENP's roll number or commission number is missing.")
				continue
			}
			const result = await this.syncActToSupremeCourt(row.enpUserId, enpCreds, row.id)
			if (!result.success && result.error) errors.push(result.error)
		}
		return errors.length === 0
			? { started: true, message: "Re-upload to the Supreme Court finished." }
			: { started: true, message: errors[0]!.slice(0, 500) }
	}

	/**
	 * Best-effort SC sync as soon as an act lands in the notarial book.
	 * Errors are logged only — meeting end / registry populate must not fail; the background
	 * sweep (`autoSyncPendingScActs`) retries anything that did not sync here.
	 */
	private async tryScSyncRegistryActAfterInsert(enpUserId: string, actId: string): Promise<void> {
		try {
			if (!this.scRegistry.isConfigured()) return

			const enpCreds = await this.loadEnpCredentialsForScSync(enpUserId)
			if (!enpCreds?.rollNumber || !enpCreds.npn) return

			const result = await this.syncActToSupremeCourt(enpUserId, enpCreds, actId)
			if (!result.success) {
				this.log.warn(`SC auto-sync after registry insert ${actId}: ${result.error ?? "failed"}`)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`SC auto-sync after registry insert ${actId}: ${msg.slice(0, 240)}`)
		}
	}

	private async loadSessionModeForAct(
		appointmentId: string | null | undefined
	): Promise<"remote" | "in_person" | "hybrid" | null> {
		if (!appointmentId?.trim()) return null
		const [appt] = await db
			.select({ sessionMode: appointments.sessionMode })
			.from(appointments)
			.where(eq(appointments.id, appointmentId.trim()))
			.limit(1)
		return appt?.sessionMode ?? null
	}

	private async loadAppointmentPurposeForAct(
		appointmentId: string | null | undefined
	): Promise<string | null> {
		if (!appointmentId?.trim()) return null
		const [appt] = await db
			.select({ description: appointments.description })
			.from(appointments)
			.where(eq(appointments.id, appointmentId.trim()))
			.limit(1)
		return appt?.description?.trim() || null
	}

	private async loadAppointmentLocationForAct(
		appointmentId: string | null | undefined
	): Promise<string | null> {
		if (!appointmentId?.trim()) return null
		const [appt] = await db
			.select({ location: appointments.location })
			.from(appointments)
			.where(eq(appointments.id, appointmentId.trim()))
			.limit(1)
		return appt?.location?.trim() || null
	}

	private async loadMeetingDocumentTypeForAct(
		appointmentId: string | null | undefined,
		description: string | null
	): Promise<string | null> {
		const { documentFileObjectId } = parseRegistryActDescription(description)
		if (!appointmentId?.trim() || !documentFileObjectId) return null
		const [link] = await db
			.select({
				documentType: appointmentDocuments.documentType,
				notarizationType: appointmentDocuments.notarizationType,
			})
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId.trim()),
					eq(appointmentDocuments.fileObjectId, documentFileObjectId)
				)
			)
			.limit(1)
		return link?.notarizationType ?? link?.documentType ?? null
	}

	private async loadPdfBytesForRegistryAct(
		enpUserId: string,
		row: typeof registryActs.$inferSelect
	): Promise<{ bytes: Buffer; fileName: string } | null> {
		const { documentFileObjectId } = parseRegistryActDescription(row.description)
		const title = row.title.trim() || "notarized_document.pdf"
		const fileName = title.toLowerCase().endsWith(".pdf") ? title : `${title}.pdf`

		const fetchPdf = async (url: string | null | undefined): Promise<Buffer | null> => {
			if (!url?.startsWith("http") || isDoconchainAbsentProjectRoute(url)) return null
			try {
				const res = await fetchDoconchainNoProjectDownload(url, {
					signal: AbortSignal.timeout(25_000),
				})
				if (!res.ok) return null
				const buf = Buffer.from(await res.arrayBuffer())
				return buf.length > 0 ? buf : null
			} catch {
				return null
			}
		}

		const stored = await fetchPdf(row.documentUrl?.trim())
		if (stored) return { bytes: stored, fileName }

		if (!documentFileObjectId) return null

		// A sealed QSIGN package is read from file storage, not over HTTP (QUA-614).
		const qsignProject = await this.loadQuicksignProjectForDocument(
			enpUserId,
			documentFileObjectId,
			row.appointmentId
		)
		if (sealedQsignPackageFileId(qsignProject)) {
			const sealed = await loadSealedQsignPdfBytes(
				qsignProject,
				fileId => this.files.readStoredFileBuffer(fileId),
				message =>
					this.log.warn(`Sealed QSIGN PDF unreadable for act ${row.id}: ${message.slice(0, 200)}`)
			)
			if (!sealed) return null
			// Older packages sealed with a PDF open password still go to the Supreme Court as before;
			// only log it.
			if (pdfIsEncrypted(sealed)) {
				this.log.warn(
					`Sealed QSIGN PDF for act ${row.id} is password-encrypted (older seal); uploading as before.`
				)
			}
			return { bytes: sealed, fileName }
		}
		if (qsignProject?.signingProvider === "qsign") return null

		// Stored DocOnChain links are pre-signed and expire; resolve a fresh one from the file object.
		const fresh = await fetchPdf(
			await this.resolveNotarizedPdfUrlForRegistryAct(
				enpUserId,
				documentFileObjectId,
				row.appointmentId
			)
		)
		return fresh ? { bytes: fresh, fileName } : null
	}

	async getScpEnbSubmitSchedule(): Promise<{ enabledOn: string | null; updatedAt: string | null }> {
		try {
			const [row] = await db
				.select({
					enabledOn: scpEnbSubmitSchedule.enabledOn,
					updatedAt: scpEnbSubmitSchedule.updatedAt,
				})
				.from(scpEnbSubmitSchedule)
				.where(eq(scpEnbSubmitSchedule.id, "singleton"))
				.limit(1)
			return {
				enabledOn: row?.enabledOn ?? null,
				updatedAt: row?.updatedAt?.toISOString() ?? null,
			}
		} catch (error) {
			if (!isMissingScpSubmitScheduleTable(error)) throw error
			return { enabledOn: null, updatedAt: null }
		}
	}

	async setScpEnbSubmitSchedule(
		enabledOn: string | null,
		updatedByUserId: string
	): Promise<{ enabledOn: string | null; updatedAt: string | null }> {
		const now = new Date()
		try {
			const [row] = await db
				.insert(scpEnbSubmitSchedule)
				.values({
					id: "singleton",
					enabledOn,
					updatedByUserId,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: scpEnbSubmitSchedule.id,
					set: { enabledOn, updatedByUserId, updatedAt: now },
				})
				.returning({
					enabledOn: scpEnbSubmitSchedule.enabledOn,
					updatedAt: scpEnbSubmitSchedule.updatedAt,
				})
			return {
				enabledOn: row?.enabledOn ?? null,
				updatedAt: row?.updatedAt?.toISOString() ?? null,
			}
		} catch (error) {
			if (isMissingScpSubmitScheduleTable(error)) {
				throw new BadRequestException(
					"The SCP submit date is not on this database yet. Create the scp_enb_submit_schedule table, then save again."
				)
			}
			throw error
		}
	}

	/** Null when the book may be uploaded. Otherwise the sentence shown to the ENP. */
	private async scpMonthlyBookSubmitBlockReason(bookYearKey: string): Promise<string | null> {
		const today = new Date()
		if (bookYearKey < manilaBookYearKey(today)) return null
		const schedule = await this.getScpEnbSubmitSchedule()
		const enabledOn = schedule.enabledOn
		const todayManila = manilaCalendarDate(today)
		if (enabledOn && enabledOn.slice(0, 7) === bookYearKey && todayManila >= enabledOn) return null
		const bookLabel = this.formatMonthlyBookLabel(bookYearKey)
		if (enabledOn && enabledOn.slice(0, 7) === bookYearKey) {
			return `${bookLabel} can be submitted on ${formatManilaCalendarDate(enabledOn)}. Each monthly book is submitted only once.`
		}
		return `${bookLabel} can be submitted once the month has ended — each monthly book is submitted only once.`
	}

	private formatMonthlyBookLabel(bookYearKey: string): string {
		const [yearStr, monthStr] = bookYearKey.split("-")
		const year = Number.parseInt(yearStr ?? "", 10)
		const month = Number.parseInt(monthStr ?? "", 10)
		if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
			return bookYearKey
		}
		const monthName = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long" })
		return `Book ${month} — ${monthName} ${year}`
	}

	private bookYearKeyFromExecutedAt(executedAt: string): string | null {
		const executed = new Date(executedAt)
		if (Number.isNaN(executed.getTime())) return null
		return manilaBookYearKey(executed)
	}

	/**
	 * Emails the monthly notarial book PDF to the ENF accreditation inbox,
	 * then uploads the same book through Supreme Court `POST /enb/upload`.
	 * The Court endpoint does not forward the PDF to that inbox.
	 */
	async emailMonthlyNotarialBook(
		enpUserId: string,
		input: EmailMonthlyNotarialBook
	): Promise<EmailMonthlyNotarialBookResult> {
		if (!env.RESEND_API_KEY?.trim() && !isSmtpEmailConfigured()) {
			throw new BadRequestException(
				"Email is not configured on this server, so the notarial book was not sent."
			)
		}

		const acts = await this.findAllForEnp(enpUserId)
		const monthActs = acts.filter(
			a => this.bookYearKeyFromExecutedAt(a.executedAt) === input.bookYearKey
		)
		const accountEmail = await this.loadEnpEmail(enpUserId)
		if (!accountEmail) {
			throw new BadRequestException(
				"Your account email is required before emailing the monthly book."
			)
		}
		const bookLabel = this.formatMonthlyBookLabel(input.bookYearKey)
		const pdfBytes = await this.renderMonthlyBookPdf(enpUserId, input.bookYearKey, monthActs)
		const text = withAccountEmail(input.body.trim(), accountEmail)
		const html = `<div style="font-family:sans-serif;white-space:pre-wrap">${escapeEmailText(text)}</div>`
		const filename = `notarial-book-${input.bookYearKey}.pdf`

		await this.email.sendNotarizedPdfDelivery(ENF_ACCREDITATION_EMAIL, {
			subject: input.subject.trim(),
			html,
			text,
			filename,
			pdf: pdfBytes,
			replyTo: accountEmail,
		})

		const entryCount = monthActs.length
		const emailed = `${bookLabel} (${entryCount} ${entryCount === 1 ? "entry" : "entries"}) was emailed to ${ENF_ACCREDITATION_EMAIL}.`
		const emailedAt = new Date()
		const supremeCourt = await this.uploadMonthlyBookAfterEmail(enpUserId, input.bookYearKey)

		await this.recordMonthlyBookSubmission(enpUserId, input.bookYearKey, {
			entryCount,
			emailedAt,
			scpStatus: supremeCourt.status,
			...(supremeCourt.status === "submitted" ? { scpSubmittedAt: new Date() } : {}),
			scpMessage: supremeCourt.message,
		})

		return {
			status: "sent",
			message: `${emailed} ${supremeCourt.message}`,
			sentTo: ENF_ACCREDITATION_EMAIL,
			bookLabel,
			entryCount,
			submittedAt: emailedAt.toISOString(),
			supremeCourtStatus: supremeCourt.status,
			supremeCourtMessage: supremeCourt.message,
		}
	}

	/** Court upload after the accreditation email. A Court refusal does not undo the email. */
	private async uploadMonthlyBookAfterEmail(
		enpUserId: string,
		bookYearKey: string
	): Promise<{ status: "submitted" | "failed" | "skipped"; message: string }> {
		try {
			const result = await this.submitMonthlyNotarialBook(enpUserId, {
				bookYearKey,
				destination: "scp",
			})
			if (result.status === "submitted") {
				return { status: "submitted", message: result.message }
			}
			return {
				status: result.status === "failed" ? "failed" : "skipped",
				message: `Supreme Court upload was not completed. ${result.message}`,
			}
		} catch (e) {
			const detail = monthlyBookErrorDetail(e)
			const skipped =
				detail.includes("once the month has ended") ||
				detail.includes("not synced") ||
				detail.includes("document upload") ||
				detail.includes("not configured") ||
				detail.includes("Notary Public Number")
			this.log.warn(
				`SC ENB upload after email ${skipped ? "skipped" : "failed"} enp=${enpUserId} book=${bookYearKey}: ${detail.slice(0, 300)}`
			)
			return {
				status: skipped ? "skipped" : "failed",
				message: `Supreme Court upload was not completed. ${detail}`,
			}
		}
	}

	private async renderMonthlyBookPdf(
		enpUserId: string,
		bookYearKey: string,
		monthActs: RegistryAct[]
	): Promise<Buffer> {
		const [prof] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				ledgerSignatureImageData: enpProfiles.ledgerSignatureImageData,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!prof) {
			throw new BadRequestException("ENP profile is required before emailing the monthly book.")
		}

		const [yearStr, monthStr] = bookYearKey.split("-")
		const year = Number.parseInt(yearStr ?? "", 10)
		const month = Number.parseInt(monthStr ?? "", 10)
		if (!Number.isInteger(month) || month < 1 || month > 12) {
			throw new BadRequestException(`Invalid monthly book ${bookYearKey}.`)
		}

		const orderedActs = [...monthActs].sort((a, b) => {
			const pa = this.parsePageNumber(a.pageNo)
			const pb = this.parsePageNumber(b.pageNo)
			if (pa !== pb) return pa - pb
			return new Date(a.executedAt).getTime() - new Date(b.executedAt).getTime()
		})

		const digitalSignature = await loadEnpDigitalSignature(enpUserId)
		return buildEnbBookPdf(orderedActs, {
			enpName: formatEnpPartyName(prof),
			rollNumber: scNormalizeId(prof.rollNo, "RN-") || "-",
			notaryPublicNumber: scNormalizeId(prof.npnCommissionNo, "NPN-") || "-",
			commissionValidUntil: prof.commissionValidUntil ?? null,
			notaryFacilityNumber: scNormalizeId(env.SUPREME_COURT_NFN, "NFN-") || "-",
			bookNumber: month,
			year,
			month,
			enpSignatureImageData: digitalSignature.resolved?.imageDataUrl ?? null,
			enpSignatureTypedText: digitalSignature.resolved?.typedText ?? null,
			facilityName: enbFacilityNameForBrand(currentBrand().id),
		})
	}

	/**
	 * Monthly ENB submission. SCP uploads the generated book PDF via SC `POST /enb/upload`;
	 * ENA is still a placeholder.
	 */
	async submitMonthlyNotarialBook(
		enpUserId: string,
		input: SubmitMonthlyNotarialBook
	): Promise<SubmitMonthlyNotarialBookResult> {
		const blockReason = await this.scpMonthlyBookSubmitBlockReason(input.bookYearKey)
		if (blockReason) throw new BadRequestException(blockReason)

		// Months without entries are still submitted (as an empty book) so no book number is skipped.
		const acts = await this.findAllForEnp(enpUserId)
		const monthActs = acts.filter(
			a => this.bookYearKeyFromExecutedAt(a.executedAt) === input.bookYearKey
		)

		const pendingSyncCount = monthActs.filter(a => {
			if (a.completionStatus === "void") return false
			if (a.scStatus === "synced" || a.scStatus === "approved") return false
			// Cancelled slots with no principal cannot sync; keep them in the book but do not
			// deadlock monthly SCP upload (the PDF still shows Cancelled).
			if (
				a.appointmentStatus === "cancelled" &&
				!registryActHasSyncablePrincipal(a.parties)
			) {
				return false
			}
			return true
		}).length

		const bookLabel = this.formatMonthlyBookLabel(input.bookYearKey)
		const destinationLabel =
			input.destination === "scp" ? "Supreme Court Portal (SCP)" : "Electronic Notary Archive (ENA)"

		if (input.destination === "scp") {
			return this.submitMonthlyBookToSupremeCourt(enpUserId, input.bookYearKey, monthActs, {
				bookLabel,
				pendingSyncCount,
			})
		}

		this.log.log(
			`Monthly notarial book submit placeholder: enp=${enpUserId} book=${input.bookYearKey} destination=${input.destination} entries=${monthActs.length}`
		)

		return {
			status: "placeholder",
			message: `Monthly book submission to ${destinationLabel} is not yet connected. ${monthActs.length} ${monthActs.length === 1 ? "entry" : "entries"} in ${bookLabel} would be submitted when integration is enabled.`,
			bookLabel,
			entryCount: monthActs.length,
			pendingSyncCount,
			destination: input.destination,
			submittedAt: new Date().toISOString(),
		}
	}

	/**
	 * QUA-614 gate for the monthly book. An act that registered with the Supreme Court but whose
	 * document upload failed (or never had a PDF) must not go out in a book SC accepts only once,
	 * so the submit is refused, naming the entries, until the upload is retried. Void entries and
	 * incomplete slots (registered without a PDF by design) are exempt. Returns null when clear.
	 */
	private async monthlyBookUploadGateMessage(
		monthActs: RegistryAct[],
		bookLabel: string
	): Promise<string | null> {
		const candidates = monthActs.filter(a => a.completionStatus === "completed")
		if (candidates.length === 0) return null
		const rows = await db
			.select({
				id: registryActs.id,
				actNumber: registryActs.actNumber,
				entryNumber: registryActs.entryNumber,
				scUploadStatus: registryActs.scUploadStatus,
			})
			.from(registryActs)
			.where(
				and(
					inArray(
						registryActs.id,
						candidates.map(a => a.id)
					),
					inArray(registryActs.scUploadStatus, [...MONTHLY_BOOK_BLOCKING_UPLOAD_STATUSES])
				)
			)
		return monthlyBookUploadGateFromRows(rows, bookLabel)
	}

	private async submitMonthlyBookToSupremeCourt(
		enpUserId: string,
		bookYearKey: string,
		monthActs: RegistryAct[],
		meta: { bookLabel: string; pendingSyncCount: number }
	): Promise<SubmitMonthlyNotarialBookResult> {
		const { bookLabel, pendingSyncCount } = meta
		const entryCount = monthActs.length
		const base = { bookLabel, entryCount, pendingSyncCount, destination: "scp" as const }

		if (pendingSyncCount > 0) {
			throw new BadRequestException(
				`${pendingSyncCount} ${pendingSyncCount === 1 ? "entry in" : "entries in"} ${bookLabel} ${pendingSyncCount === 1 ? "is" : "are"} not synced to the Supreme Court yet. Sync every entry first — SC accepts each monthly book only once.`
			)
		}
		const uploadBlocked = await this.monthlyBookUploadGateMessage(monthActs, bookLabel)
		if (uploadBlocked) throw new BadRequestException(uploadBlocked)
		if (!supremeCourtIsConfigured()) {
			throw new BadRequestException(
				"Supreme Court API is not configured on this server (SUPREME_COURT_* env vars)."
			)
		}

		const [prof] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				ledgerSignatureImageData: enpProfiles.ledgerSignatureImageData,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		const npn = scNormalizeId(prof?.npnCommissionNo, "NPN-")
		if (!prof || !npn) {
			throw new BadRequestException(
				"Add your Notary Public Number (NPN) to your profile before submitting the monthly book."
			)
		}
		const nfn = scNormalizeId(env.SUPREME_COURT_NFN, "NFN-")

		const [yearStr, monthStr] = bookYearKey.split("-")
		const year = Number.parseInt(yearStr ?? "", 10)
		const month = Number.parseInt(monthStr ?? "", 10)
		/** SC rule: book number = calendar month (1–12), regardless of year. */
		const bookNumber = month
		if (!Number.isInteger(bookNumber) || bookNumber < 1 || bookNumber > 12) {
			throw new BadRequestException(`Invalid monthly book ${bookYearKey}.`)
		}

		const orderedActs = [...monthActs].sort((a, b) => {
			const pa = this.parsePageNumber(a.pageNo)
			const pb = this.parsePageNumber(b.pageNo)
			if (pa !== pb) return pa - pb
			return new Date(a.executedAt).getTime() - new Date(b.executedAt).getTime()
		})

		const digitalSignature = await loadEnpDigitalSignature(enpUserId)
		const pdfBytes = await buildEnbBookPdf(orderedActs, {
			enpName: formatEnpPartyName(prof),
			rollNumber: scNormalizeId(prof.rollNo, "RN-") || "-",
			notaryPublicNumber: npn,
			commissionValidUntil: prof.commissionValidUntil ?? null,
			notaryFacilityNumber: nfn,
			bookNumber,
			year,
			month,
			enpSignatureImageData: digitalSignature.resolved?.imageDataUrl ?? null,
			enpSignatureTypedText: digitalSignature.resolved?.typedText ?? null,
			facilityName: enbFacilityNameForBrand(currentBrand().id),
		})

		const token = await getSupremeCourtAccessToken()
		let result: Awaited<ReturnType<typeof uploadEnbToSupremeCourt>>
		try {
			result = await uploadEnbToSupremeCourt({
				token,
				notaryFacilityNumber: nfn,
				notaryPublicNumber: npn,
				notarialBookNumber: bookNumber,
				year,
				month,
				pdfBytes,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`SC ENB upload failed enp=${enpUserId} book=${bookYearKey}: ${msg.slice(0, 300)}`
			)
			const message = `Supreme Court ENB upload failed: ${msg.slice(0, 300)}`
			await this.recordMonthlyBookSubmission(enpUserId, bookYearKey, {
				entryCount,
				scpStatus: "failed",
				scpMessage: message,
			})
			return {
				...base,
				status: "failed",
				message,
				submittedAt: new Date().toISOString(),
			}
		}

		const envLabel =
			supremeCourtEnvironment() === "production" ? "Supreme Court" : "Supreme Court (staging)"
		if (result.status === "already_exists") {
			this.log.log(`SC ENB already on file enp=${enpUserId} book=${bookYearKey}: ${result.detail}`)
			const message = `${bookLabel} is already on file with the ${envLabel}. SC accepts each monthly book only once.`
			const submittedAt = new Date()
			await this.recordMonthlyBookSubmission(enpUserId, bookYearKey, {
				entryCount,
				scpStatus: "submitted",
				scpSubmittedAt: submittedAt,
				scpMessage: message,
			})
			return {
				...base,
				status: "submitted",
				message,
				submittedAt: submittedAt.toISOString(),
			}
		}

		this.log.log(
			`SC ENB uploaded enp=${enpUserId} book=${bookYearKey} bookNo=${bookNumber} documentId=${result.documentId} s3Key=${result.s3Key}`
		)
		const message = `${bookLabel} (${entryCount} ${entryCount === 1 ? "entry" : "entries"}) was uploaded to the ${envLabel}. Reference: ${result.documentId || result.s3Key}.`
		const submittedAt = new Date()
		await this.recordMonthlyBookSubmission(enpUserId, bookYearKey, {
			entryCount,
			scpStatus: "submitted",
			scpSubmittedAt: submittedAt,
			scpMessage: message,
		})
		return {
			...base,
			status: "submitted",
			message,
			submittedAt: submittedAt.toISOString(),
		}
	}

	async bulkScSync(enpUserId: string, actIds: string[]): Promise<BulkScSyncResult> {
		if (actIds.length === 0) {
			return { submitted: 0, failed: 0, results: [] }
		}

		try {
			return await this.bulkScSyncInner(enpUserId, actIds)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`SC bulk sync failed: ${msg.slice(0, 240)}`)
			return {
				submitted: 0,
				failed: actIds.length,
				results: actIds.map(actId => ({
					actId,
					success: false as const,
					error: msg.slice(0, 500),
				})),
			}
		}
	}

	private async bulkScSyncInner(enpUserId: string, actIds: string[]): Promise<BulkScSyncResult> {
		// Holding a commission number is not the same as holding a live commission:
		// transmitting to the National Electronic Notarial Repository requires one that
		// has not expired, been revoked, cancelled, suspended or disqualified.
		const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
		if (!commission.ok) {
			return {
				submitted: 0,
				failed: actIds.length,
				results: actIds.map(actId => ({
					actId,
					success: false,
					error: commission.detail,
				})),
			}
		}

		const enpCreds = await this.loadEnpCredentialsForScSync(enpUserId)
		if (!enpCreds?.rollNumber || !enpCreds.npn) {
			return {
				submitted: 0,
				failed: actIds.length,
				results: actIds.map(actId => ({
					actId,
					success: false,
					error:
						"Complete your ENP profile (roll number and commission number) before Supreme Court sync.",
				})),
			}
		}

		const results = await Promise.all(
			actIds.map(actId => this.syncActToSupremeCourt(enpUserId, enpCreds, actId))
		)

		const normalized = actIds.map(actId => {
			const r = results.find(x => x.actId === actId)
			if (!r) {
				return { actId, success: false as const, error: "SC sync failed" }
			}
			if (r.success) {
				return { actId, success: true as const, error: null }
			}
			const err = typeof r.error === "string" && r.error.trim() ? r.error : "SC sync failed"
			return { actId, success: false as const, error: err }
		})

		return {
			submitted: normalized.filter(r => r.success).length,
			failed: normalized.filter(r => !r.success).length,
			results: normalized,
		}
	}

	/**
	 * Registers one act with the Supreme Court (or retries its PDF upload when already registered).
	 * Concurrent callers for the same act share one run so SC never receives a duplicate record.
	 */
	private syncActToSupremeCourt(
		enpUserId: string,
		enpCreds: ScRegistryEnpCredentials,
		actId: string
	): Promise<ScActSyncResult> {
		const inFlight = this.scSyncInFlight.get(actId)
		if (inFlight) return inFlight
		const run = this.syncActToSupremeCourtInner(enpUserId, enpCreds, actId).finally(() =>
			this.scSyncInFlight.delete(actId)
		)
		this.scSyncInFlight.set(actId, run)
		return run
	}

	private async syncActToSupremeCourtInner(
		enpUserId: string,
		enpCreds: ScRegistryEnpCredentials,
		actId: string
	): Promise<ScActSyncResult> {
		try {
			const [row] = await db
				.select()
				.from(registryActs)
				.where(and(eq(registryActs.enpUserId, enpUserId), eq(registryActs.id, actId)))
				.limit(1)
			if (!row) return { actId, success: false, error: `Act ${actId} not found` }
			if (shouldSkipScSyncForIncompleteAct(row)) {
				return {
					actId,
					success: false,
					error: "Incomplete entry has no principal name; skipped Supreme Court sync."
				}
			}

			const meetingDocumentType = await this.loadMeetingDocumentTypeForAct(
				row.appointmentId,
				row.description
			)

			if (
				row.scStatus === "synced" ||
				row.scStatus === "approved" ||
				hasLiveScExternalRef(row.scExternalRef)
			) {
				// Incomplete ENB slots are registered without a notarized PDF — do not retry upload.
				if (
					row.completionStatus === "incomplete" ||
					(row.scUploadStatus !== "failed" &&
						row.scUploadStatus !== "missing_pdf" &&
						!isScReuploadStatus(row.scUploadStatus))
				) {
					return { actId, success: true, error: null }
				}
				const uploadError = await this.retryScDocumentUpload(enpUserId, row, meetingDocumentType)
				return uploadError
					? {
							actId,
							success: false,
							error: `Registered with the Supreme Court, but document upload failed: ${uploadError}`,
						}
					: { actId, success: true, error: null }
			}

			const [pdf, sessionMode, parties] = await Promise.all([
				this.loadPdfBytesForRegistryAct(enpUserId, row),
				this.loadSessionModeForAct(row.appointmentId),
				this.resolveScPartiesForAct(row),
			])

			const submit = await this.scRegistry.submitAct({
				enpUserId,
				externalActId: row.id,
				actNumber: row.actNumber,
				actType: scActTypeForRegistryRow(row.actType, meetingDocumentType),
				title: row.title,
				parties,
				executedAtIso: executedAtToIso(row.executedAt),
				bookNo: row.bookNo,
				pageNo: row.pageNo,
				description: row.description,
				enp: enpCreds,
				sessionMode,
				pdf,
			})
			await this.persistScSubmitResult(actId, submit, parties)

			if (!submit.ok) {
				return { actId, success: false, error: submit.error ?? "SC sync failed" }
			}
			// Incomplete ENB slots are Supreme Court registry records without a notarized PDF.
			if (row.completionStatus === "incomplete") {
				return { actId, success: true, error: null }
			}
			if (submit.upload?.status === "failed" || submit.upload?.status === "missing_pdf") {
				const reason =
					submit.upload.status === "failed"
						? submit.upload.error
						: "Notarized PDF is not available yet."
				return {
					actId,
					success: false,
					error: `Registered with the Supreme Court, but document upload failed: ${reason}`,
				}
			}
			return { actId, success: true, error: null }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`SC sync act ${actId}: ${msg.slice(0, 240)}`)
			try {
				await db
					.update(registryActs)
					.set({
						scStatus: "sync_failed",
						scRejectionReason: msg.slice(0, 500),
						updatedAt: new Date(),
					})
					.where(eq(registryActs.id, actId))
				this.scheduleEnbBackup(actId)
			} catch {
				/* ignore secondary DB failure */
			}
			return { actId, success: false, error: msg.slice(0, 500) }
		}
	}

	/**
	 * Background auto-sync for notarial book entries that have not reached the Supreme Court yet,
	 * failed a previous attempt, or were registered without their notarized PDF.
	 * Scoped to one ENP when `enpUserId` is set; otherwise sweeps all ENPs (cron).
	 * Returns how many acts finished fully synced.
	 */
	async autoSyncPendingScActs(enpUserId?: string): Promise<number> {
		if (!this.scRegistry.isConfigured()) return 0

		const now = Date.now()
		const settledBefore = new Date(now - SC_AUTO_SYNC_SETTLE_MS)
		const retryBefore = new Date(now - SC_AUTO_SYNC_RETRY_MS)

		const candidates = await db
			.select({ row: registryActs })
			.from(registryActs)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, registryActs.enpUserId))
			.leftJoin(appointments, eq(registryActs.appointmentId, appointments.id))
			.where(
				and(
					enpUserId ? eq(registryActs.enpUserId, enpUserId) : undefined,
					// Incomplete ENB slots are still Supreme Court / notarial-book records.
					inArray(registryActs.completionStatus, ["completed", "incomplete"]),
					or(
						isNull(registryActs.appointmentId),
						inArray(appointments.status, ["ended", "cancelled"])
					),
					isNotNull(enpProfiles.rollNo),
					ne(enpProfiles.rollNo, ""),
					isNotNull(enpProfiles.npnCommissionNo),
					ne(enpProfiles.npnCommissionNo, ""),
					or(
						and(
							inArray(registryActs.scStatus, ["draft", "pending_upload", "uploaded"]),
							lt(registryActs.updatedAt, settledBefore)
						),
						and(eq(registryActs.scStatus, "sync_failed"), lt(registryActs.updatedAt, retryBefore)),
						// PDF upload retries only for completed acts — incomplete slots have no notarized PDF.
						and(
							eq(registryActs.completionStatus, "completed"),
							inArray(registryActs.scStatus, ["synced", "approved"]),
							inArray(registryActs.scUploadStatus, ["failed", "missing_pdf"]),
							lt(registryActs.updatedAt, retryBefore)
						),
						// T-015: a corrected copy waits only for the settle delay before its re-upload;
						// same "SC holds the act" rule as publish (incl. a live sc_external_ref).
						scReuploadSweepCondition(settledBefore, retryBefore)
					)
				)
			)
			.orderBy(asc(registryActs.executedAt))
			.limit(SC_AUTO_SYNC_BATCH)

		const pending = candidates
			.map(c => c.row)
			.filter(row => !isUnresolvedDoconchainStampAct(row) && !shouldSkipScSyncForIncompleteAct(row))
		if (pending.length === 0) return 0

		const byEnp = new Map<string, (typeof registryActs.$inferSelect)[]>()
		for (const row of pending) {
			const list = byEnp.get(row.enpUserId) ?? []
			list.push(row)
			byEnp.set(row.enpUserId, list)
		}

		let synced = 0
		for (const [enp, rows] of byEnp) {
			const enpCreds = await this.loadEnpCredentialsForScSync(enp)
			if (!enpCreds?.rollNumber || !enpCreds.npn) continue

			// Duplicate rows for one document must not each get their own SC record.
			const siblings = await db.select().from(registryActs).where(eq(registryActs.enpUserId, enp))
			const canonicalIds = new Set(this.dedupeRegistryActRows(siblings).map(r => r.id))

			for (const row of rows) {
				if (!canonicalIds.has(row.id)) continue
				const result = await this.syncActToSupremeCourt(enp, enpCreds, row.id)
				if (result.success) synced++
				else this.log.debug(`SC auto-sync act ${row.id}: ${result.error ?? "failed"}`)
			}
		}

		if (synced > 0) this.log.log(`SC auto-sync: ${synced} notarial act(s) synced`)
		return synced
	}

	async recordIncompleteAct(enpUserId: string, input: RecordIncompleteAct): Promise<RegistryAct> {
		const govId = await assertGovernmentIdAllowsNotarialActs(enpUserId)
		if (!govId.ok) throw new ForbiddenException(govId.detail)
		const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
		if (!commission.ok) throw new ForbiddenException(commission.detail)

		const executedAt = input.executedAt ? new Date(input.executedAt) : new Date()
		if (Number.isNaN(executedAt.getTime())) {
			throw new BadRequestException("Invalid executedAt")
		}

		const linkedAppointmentId = await this.resolveAppointmentId(enpUserId, input.appointmentId)
		const actNumber = await this.nextActNumber(enpUserId)
		const bookNo = this.resolveEnbBookNo(executedAt)
		const pageNo = this.formatEnbPageNo(await this.nextEnbPageNo(enpUserId, executedAt))
		const now = new Date()
		const enbFields = this.registryEnbFields({
			actNumber,
			pageNo,
			executedAt,
			completionStatus: "incomplete",
			incompleteReason: input.incompleteReason.trim(),
			incompleteCircumstances: input.incompleteCircumstances.trim(),
		})

		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: linkedAppointmentId,
				actNumber,
				actType: input.actType,
				title: input.title.trim(),
				parties: input.parties,
				executedAt,
				documentUrl: null,
				bookNo,
				pageNo,
				feePhp: null,
				description: null,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				scEnvironment: null,
				storageExpiresAt: computeInitialStorageExpiresAt(executedAt),
				...enbFields,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to record incomplete act")
		this.scheduleEnbBackup(row.id)
		const sessionMode = await this.loadSessionModeForAct(row.appointmentId)
		const appointmentPurpose = await this.loadAppointmentPurposeForAct(row.appointmentId)
		const appointmentLocation = await this.loadAppointmentLocationForAct(row.appointmentId)
		return withAppointmentPlace(rowToAct(row, sessionMode, appointmentPurpose), appointmentLocation)
	}

	/**
	 * Publish every reserved ENB slot for a paid/confirmed booking that was cancelled.
	 * Demotes unresolved stamp shells, updates draft/incomplete rows with the cancel reason,
	 * and creates book rows from locked eDST entry numbers when no act exists yet.
	 * Does not overwrite a real notarized completed act or an already void act.
	 */
	async recordCancelledInSessionAct(args: {
		enpUserId: string
		appointmentId: string
		reason: string
		title: string
		notarizationType: string
	}): Promise<void> {
		const reason = args.reason.trim()
		if (!reason) return

		const now = new Date()
		const [apt] = await db
			.select({ scheduledAt: appointments.scheduledAt })
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		// Keep cancelled rows in the monthly book that reserved their Doc No.
		const bookDate = apt?.scheduledAt ?? now
		const clientParties = await this.loadClientPrincipalPartiesForAppointment(args.appointmentId)

		const existing = await db
			.select()
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, args.enpUserId),
					eq(registryActs.appointmentId, args.appointmentId)
				)
			)

		const coveredEntryNumbers = new Set<string>()
		for (const row of existing) {
			const entry = row.entryNumber?.trim()
			if (entry) coveredEntryNumbers.add(entry)

			if (row.completionStatus === "void") continue
			if (isRealNotarizedAct(row)) continue

			// Document already sealed in this multi-doc session — keep it completed in the ENB.
			const sealedPromotion = sealedActCompletionPromotion(row)
			if (sealedPromotion) {
				await db
					.update(registryActs)
					.set({
						...sealedPromotion,
						executedAt: bookDate,
						updatedAt: now,
					})
					.where(eq(registryActs.id, row.id))
				this.scheduleEnbBackup(row.id)
				continue
			}

			const placeholderReasons = new Set([
				MID_SESSION_INCOMPLETE_REASON,
				AWAITING_NOTARIZATION_REASON,
			])
			const current = row.incompleteReason?.trim()
			const shouldPublish =
				isUnresolvedDoconchainStampAct(row) ||
				row.completionStatus === "incomplete" ||
				!current ||
				placeholderReasons.has(current)

			if (!shouldPublish) continue

			const shouldBackfillParties =
				clientParties.length > 0 && !registryActHasSyncablePrincipal(row.parties)

			await db
				.update(registryActs)
				.set({
					completionStatus: "incomplete",
					incompleteReason: reason,
					executedAt: bookDate,
					...(shouldBackfillParties ? { parties: clientParties } : {}),
					updatedAt: now,
				})
				.where(eq(registryActs.id, row.id))
			this.scheduleEnbBackup(row.id)
		}

		// IEN payment shells have no appointment_documents; use review-file eDST locks.
		const lockedDocs = await loadNotarizationDocsForAppointment(args.appointmentId)

		for (const doc of lockedDocs) {
			const entryNumber = doc.edstEntryNumber?.trim()
			if (!entryNumber || coveredEntryNumbers.has(entryNumber)) continue

			const fields = registryFieldsFromEntryNumber(entryNumber)
			if (!fields) continue

			const marker = `${MEETING_FILE_DEDUPE_PREFIX}${doc.fileObjectId}`
			const alreadyLinked = existing.some(row => {
				const desc = row.description ?? ""
				return desc === marker || desc.includes(marker)
			})
			if (alreadyLinked) continue

			const title =
				doc.displayName?.trim() ||
				doc.documentType?.trim() ||
				args.title.trim() ||
				"Cancelled notarization session"
			const [row] = await db
				.insert(registryActs)
				.values({
					enpUserId: args.enpUserId,
					appointmentId: args.appointmentId,
					actNumber: fields.actNumber,
					actType: registryActTypeForCancelledSession(
						doc.notarizationType ?? args.notarizationType
					),
					title,
					parties: clientParties,
					executedAt: bookDate,
					documentUrl: null,
					bookNo: fields.bookNo,
					pageNo: fields.pageNo,
					feePhp: null,
					description: marker,
					scStatus: "draft",
					scSubmittedAt: null,
					scSyncedAt: null,
					scRejectionReason: null,
					scExternalRef: null,
					scEnvironment: null,
					entryNumber: fields.entryNumber,
					completionStatus: "incomplete",
					incompleteReason: reason,
					incompleteCircumstances: null,
					storageExpiresAt: computeInitialStorageExpiresAt(now),
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: registryActs.id })
			if (row) {
				coveredEntryNumbers.add(entryNumber)
				this.scheduleEnbBackup(row.id)
			}
		}

		if (coveredEntryNumbers.size > 0 || existing.length > 0) return

		const actNumber = await this.nextActNumber(args.enpUserId)
		const bookNo = this.resolveEnbBookNo(bookDate)
		const pageNo = this.formatEnbPageNo(await this.nextEnbPageNo(args.enpUserId, bookDate))
		const enbFields = this.registryEnbFields({
			actNumber,
			pageNo,
			executedAt: bookDate,
			completionStatus: "incomplete",
			incompleteReason: reason,
		})
		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId: args.enpUserId,
				appointmentId: args.appointmentId,
				actNumber,
				actType: registryActTypeForCancelledSession(args.notarizationType),
				title: args.title.trim() || "Cancelled notarization session",
				parties: clientParties,
				executedAt: bookDate,
				documentUrl: null,
				bookNo,
				pageNo,
				feePhp: null,
				description: null,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				scEnvironment: null,
				storageExpiresAt: computeInitialStorageExpiresAt(now),
				...enbFields,
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: registryActs.id })
		if (row) this.scheduleEnbBackup(row.id)
	}

	/** Booking client as Principal for cancelled / incomplete ENB slots. */
	private async loadClientPrincipalPartiesForAppointment(
		appointmentId: string
	): Promise<RegistryActParty[]> {
		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const clientUserId = apt?.clientUserId?.trim()
		if (!clientUserId) return []

		const [profile] = await db
			.select({
				email: users.email,
				name: users.name,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(eq(users.id, clientUserId))
			.limit(1)

		const name =
			profile?.firstName?.trim() && profile?.lastName?.trim()
				? `${profile.firstName.trim()} ${profile.lastName.trim()}`
				: profile?.name?.trim() ||
					profile?.email?.split("@")[0]?.trim() ||
					""
		if (!name) return []

		const addresses = await this.loadScAddressesByUserId([clientUserId])
		return [
			{
				name,
				role: "Principal",
				userId: clientUserId,
				email: profile?.email ?? null,
				address: addresses.get(clientUserId) ?? null,
			},
		]
	}

	/**
	 * Older cancelled ENB rows were written with an empty parties list, which blocked SC sync
	 * and monthly SCP upload. Fill the booking client as Principal when missing.
	 */
	private async backfillCancelledActPartiesFromClient(enpUserId: string): Promise<number> {
		const rows = await db
			.select({
				id: registryActs.id,
				appointmentId: registryActs.appointmentId,
				parties: registryActs.parties,
			})
			.from(registryActs)
			.innerJoin(appointments, eq(registryActs.appointmentId, appointments.id))
			.where(
				and(
					eq(registryActs.enpUserId, enpUserId),
					eq(appointments.status, "cancelled"),
					eq(registryActs.completionStatus, "incomplete"),
					isNotNull(registryActs.appointmentId)
				)
			)

		const needsBackfill = rows.filter(
			row => row.appointmentId && !registryActHasSyncablePrincipal(row.parties)
		)
		if (needsBackfill.length === 0) return 0

		const partiesByAppointment = new Map<string, RegistryActParty[]>()
		let updated = 0
		const now = new Date()

		for (const row of needsBackfill) {
			const appointmentId = row.appointmentId!
			let parties = partiesByAppointment.get(appointmentId)
			if (!parties) {
				parties = await this.loadClientPrincipalPartiesForAppointment(appointmentId)
				partiesByAppointment.set(appointmentId, parties)
			}
			if (parties.length === 0) continue

			await db
				.update(registryActs)
				.set({ parties, updatedAt: now })
				.where(eq(registryActs.id, row.id))
			this.scheduleEnbBackup(row.id)
			updated += 1
		}

		return updated
	}

	/**
	 * After a notarization meeting ends without notarizing, rewrite reserved / mid-session
	 * placeholder ENB rows so the book does not keep saying the session is still pending.
	 * Does not create new acts, complete acts, or overwrite real notarized / void rows.
	 */
	async recordEndedWithoutNotarizationAct(args: {
		enpUserId: string
		appointmentId: string
	}): Promise<void> {
		const reason = SESSION_ENDED_WITHOUT_NOTARIZATION_REASON
		const now = new Date()
		const existing = await db
			.select()
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, args.enpUserId),
					eq(registryActs.appointmentId, args.appointmentId)
				)
			)

		const placeholderReasons = new Set([
			MID_SESSION_INCOMPLETE_REASON,
			AWAITING_NOTARIZATION_REASON,
		])

		for (const row of existing) {
			if (row.completionStatus === "void") continue
			if (isRealNotarizedAct(row)) continue

			const sealedPromotion = sealedActCompletionPromotion(row)
			if (sealedPromotion) {
				await db
					.update(registryActs)
					.set({
						...sealedPromotion,
						updatedAt: now,
					})
					.where(eq(registryActs.id, row.id))
				this.scheduleEnbBackup(row.id)
				continue
			}

			const current = row.incompleteReason?.trim() ?? ""
			const shouldRewrite =
				row.completionStatus === "incomplete" &&
				(current.length === 0 ||
					placeholderReasons.has(current) ||
					isUnresolvedDoconchainStampAct(row))

			if (!shouldRewrite) continue
			if (current === reason) continue

			await db
				.update(registryActs)
				.set({
					completionStatus: "incomplete",
					incompleteReason: reason,
					updatedAt: now,
				})
				.where(eq(registryActs.id, row.id))
			this.scheduleEnbBackup(row.id)
		}
	}

	async voidAct(enpUserId: string, actId: string, reason: string): Promise<RegistryAct> {
		const loaded = await this.loadActRowForEnp(enpUserId, actId)
		await this.assertActVisibleInNotarialBookAsync(loaded.row)

		const voidReason = reason.trim()
		if (!voidReason) {
			throw new BadRequestException("Void reason is required")
		}

		if (loaded.row.completionStatus === "void") {
			if (!loaded.row.voidReason?.trim()) {
				const now = new Date()
				const [row] = await db
					.update(registryActs)
					.set({
						voidReason,
						updatedAt: now,
					})
					.where(and(eq(registryActs.id, actId), eq(registryActs.enpUserId, enpUserId)))
					.returning()
				if (row) {
					this.scheduleEnbBackup(row.id)
					return withAppointmentPlace(
						rowToAct(row, loaded.sessionMode, loaded.appointmentPurpose),
						loaded.appointmentLocation
					)
				}
			}
			return withAppointmentPlace(
				rowToAct(loaded.row, loaded.sessionMode, loaded.appointmentPurpose),
				loaded.appointmentLocation
			)
		}

		if (!canVoidRegistryAct(loaded.row)) {
			throw new BadRequestException(REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE)
		}

		const now = new Date()
		const [row] = await db
			.update(registryActs)
			.set({
				completionStatus: "void",
				voidReason,
				updatedAt: now,
			})
			.where(and(eq(registryActs.id, actId), eq(registryActs.enpUserId, enpUserId)))
			.returning()
		if (!row) throw new NotFoundException(`Registry act ${actId} not found`)

		this.scheduleEnbBackup(row.id)
		await this.notifyDocumentVoided(row, voidReason)
		return withAppointmentPlace(
			rowToAct(row, loaded.sessionMode, loaded.appointmentPurpose),
			loaded.appointmentLocation
		)
	}

	/**
	 * Tell the client and the notary that a notarized document is now void.
	 *
	 * Voiding previously notified nobody on any channel, so a client could keep relying on a
	 * document the notarial book had already voided. Failures are logged and swallowed: the void
	 * itself is committed and must not be rolled back by a mail problem.
	 */
	private async notifyDocumentVoided(
		row: typeof registryActs.$inferSelect,
		voidReason: string
	): Promise<void> {
		try {
			const recipientIds = new Set<string>([row.enpUserId])
			if (row.voidRequestedByUserId) recipientIds.add(row.voidRequestedByUserId)
			if (row.appointmentId) {
				const [apt] = await db
					.select({ clientUserId: appointments.clientUserId })
					.from(appointments)
					.where(eq(appointments.id, row.appointmentId))
					.limit(1)
				if (apt?.clientUserId) recipientIds.add(apt.clientUserId)
			}

			const recipients = await db
				.select({ email: users.email })
				.from(users)
				.where(inArray(users.id, [...recipientIds]))

			for (const recipient of recipients) {
				if (!recipient.email) continue
				await this.email.sendTransactional(recipient.email, "document_voided", {
					documentTitle: row.title ?? "",
					voidedAt: (row.updatedAt ?? new Date()).toISOString(),
					reason: voidReason,
				})
			}
		} catch (error) {
			this.log.error(
				`Failed to send document_voided email for registry act ${row.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	private async assertVoidRequestAttachment(
		fileId: string,
		clientUserId: string,
		enpUserId: string
	): Promise<void> {
		const [file] = await db
			.select({
				ownerUserId: fileObjects.ownerUserId,
				purpose: fileObjects.purpose,
				mime: fileObjects.mime,
				subOrgId: fileObjects.subOrgId,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
			.limit(1)
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!isValidVoidRequestAttachment(file, clientUserId, enp?.subOrgId)) {
			throw new BadRequestException("The attached supporting document is invalid. Upload it again.")
		}
	}

	/**
	 * Client asks the ENP to void a completed notarial book entry for a signed document.
	 */
	async requestVoidForClientDocument(
		clientUserId: string,
		input: {
			appointmentId: string
			documentFileId: string
			reason: string
			attachmentFileId?: string
		}
	): Promise<RegistryAct> {
		const reason = input.reason.trim()
		if (!reason) {
			throw new BadRequestException("Please provide a reason for the void request")
		}

		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				status: appointments.status,
			})
			.from(appointments)
			.where(
				and(eq(appointments.id, input.appointmentId), eq(appointments.clientUserId, clientUserId))
			)
			.limit(1)
		if (!apt) {
			throw new NotFoundException(
				"Appointment not found or you are not the client for this session"
			)
		}
		if (apt.status !== "ended") {
			throw new BadRequestException(
				"Void requests are available after the notarization session has ended"
			)
		}

		const [docLink] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, input.appointmentId),
					eq(appointmentDocuments.fileObjectId, input.documentFileId)
				)
			)
			.limit(1)
		if (!docLink) {
			throw new NotFoundException("Document not found for this appointment")
		}

		const act = await this.findRegistryActForAppointmentDocument(
			input.appointmentId,
			input.documentFileId
		)
		if (!act) {
			throw new BadRequestException(
				"The notarial registry entry is not available yet. Contact your notary if this persists."
			)
		}

		if (act.completionStatus === "void") {
			throw new BadRequestException("This notarial book entry is already void")
		}

		if (!canVoidRegistryAct(act)) {
			throw new BadRequestException(REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE)
		}

		if (act.voidRequestReason?.trim() && act.voidRequestedAt) {
			throw new BadRequestException("You already have a pending void request for this document")
		}

		const attachmentFileId = input.attachmentFileId?.trim() || null
		if (attachmentFileId) {
			await this.assertVoidRequestAttachment(attachmentFileId, clientUserId, act.enpUserId)
		}

		const now = new Date()
		const [row] = await db
			.update(registryActs)
			.set({
				voidRequestReason: reason,
				voidRequestedAt: now,
				voidRequestedByUserId: clientUserId,
				voidRequestAttachmentFileId: attachmentFileId,
				updatedAt: now,
			})
			.where(eq(registryActs.id, act.id))
			.returning()
		if (!row) throw new NotFoundException(`Registry act ${act.id} not found`)

		this.scheduleEnbBackup(row.id)
		const sessionMode = await this.loadSessionModeForAct(row.appointmentId)
		const appointmentPurpose = await this.loadAppointmentPurposeForAct(row.appointmentId)
		const appointmentLocation = await this.loadAppointmentLocationForAct(row.appointmentId)
		return withAppointmentPlace(rowToAct(row, sessionMode, appointmentPurpose), appointmentLocation)
	}

	/**
	 * Resolve Doc./Page/Book/Series for DocOnChain `document_stamp` on Create Project.
	 * Reuses an existing registry act when present; otherwise reserves ENB numbers in a draft act
	 * so meeting-end populate keeps the same book/page as the notarial seal.
	 */
	async resolveNotarialBookStampForDoconchain(args: {
		enpUserId: string
		fileObjectId: string
		appointmentId?: string | null
		documentTitle?: string | null
		signingMode?: "live" | "pre_signed" | null
	}): Promise<{
		notarialBook: DoconchainNotarialBookStampFields
		entryNumber: string
	} | null> {
		const fileObjectId = args.fileObjectId.trim()
		if (!fileObjectId) return null

		const existing = await this.findRegistryActForDocument({
			enpUserId: args.enpUserId,
			fileObjectId,
			appointmentId: args.appointmentId,
		})
		if (existing) {
			const linkedAppointmentId = args.appointmentId?.trim() || null
			if (!existing.appointmentId && linkedAppointmentId) {
				await db
					.update(registryActs)
					.set({ appointmentId: linkedAppointmentId, updatedAt: new Date() })
					.where(eq(registryActs.id, existing.id))
			}
			return this.mapRegistryActToDoconchainStamp(existing)
		}

		const govId = await assertGovernmentIdAllowsNotarialActs(args.enpUserId)
		if (!govId.ok) return null
		const commission = await assertEnpCommissionAllowsNotarialActs(args.enpUserId)
		if (!commission.ok) return null

		const executedAt = new Date()
		const identity = await this.fieldsForDocumentAct({
			enpUserId: args.enpUserId,
			fileObjectId,
			executedAt,
		})
		const appointmentId = args.appointmentId?.trim() || null

		let reservedFeePhp: number | null = null
		let reservedFeeRemarks: string | null = null
		if (appointmentId) {
			const [docLink] = await db
				.select({
					feePhp: appointmentDocuments.feePhp,
					edstCount: appointmentDocuments.edstCount,
					edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
					feeRemarks: appointmentDocuments.feeRemarks,
				})
				.from(appointmentDocuments)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, fileObjectId)
					)
				)
				.limit(1)
			const reviewQuote = await this.loadReviewQuoteFeeForMeetingDocument({
				enpUserId: args.enpUserId,
				fileObjectId,
				appointmentId,
			})
			const quotedFee = explicitFeePhp(docLink?.feePhp) ?? explicitFeePhp(reviewQuote?.feePhp)
			reservedFeeRemarks = resolveRegistryFeeRemarks({
				appointmentDocumentFeeRemarks: docLink?.feeRemarks,
				reviewDocumentFeeRemarks: reviewQuote?.feeRemarks,
			})
			if (quotedFee !== null) {
				const appointmentFeeSet = explicitFeePhp(docLink?.feePhp) !== null
				const edst = appointmentFeeSet
					? (docLink?.edstCount ?? 0)
					: (reviewQuote?.edstCount ?? docLink?.edstCount ?? 0)
				const edstAmountPhp = appointmentFeeSet
					? typeof docLink?.edstAmountCentavos === "number"
						? docLink.edstAmountCentavos / 100
						: null
					: (reviewQuote?.edstAmountPhp ??
						(typeof docLink?.edstAmountCentavos === "number"
							? docLink.edstAmountCentavos / 100
							: null))
				reservedFeePhp = notarialBookFeePhp(quotedFee, edst, edstAmountPhp)
			}
		} else {
			const reviewQuote = await this.loadReviewQuoteFeeForMeetingDocument({
				enpUserId: args.enpUserId,
				fileObjectId,
			})
			reservedFeeRemarks = resolveRegistryFeeRemarks({
				reviewDocumentFeeRemarks: reviewQuote?.feeRemarks,
			})
			const quotedFee = explicitFeePhp(reviewQuote?.feePhp)
			if (quotedFee !== null) {
				reservedFeePhp = notarialBookFeePhp(
					quotedFee,
					reviewQuote?.edstCount ?? 0,
					reviewQuote?.edstAmountPhp
				)
			}
		}

		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId: args.enpUserId,
				appointmentId,
				actNumber: identity.actNumber,
				actType: "acknowledgment",
				title: args.documentTitle?.trim() || "Document pending notarization",
				parties: [{ name: "Pending", role: "principal" }],
				executedAt,
				documentUrl: null,
				bookNo: identity.bookNo,
				pageNo: identity.pageNo,
				feePhp: reservedFeePhp,
				feeRemarks: reservedFeeRemarks,
				description: `${MEETING_FILE_DEDUPE_PREFIX}${fileObjectId}`,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				scEnvironment: null,
				storageExpiresAt: computeInitialStorageExpiresAt(executedAt),
				entryNumber: identity.entryNumber,
				completionStatus: identity.completionStatus,
				incompleteReason: identity.incompleteReason,
				incompleteCircumstances: identity.incompleteCircumstances,
				createdAt: executedAt,
				updatedAt: executedAt,
			})
			.returning()
		if (!row) return null

		this.scheduleEnbBackup(row.id)
		return this.mapRegistryActToDoconchainStamp(row)
	}

	/**
	 * When QuickSign/IEN creates an appointment after the ENB stamp was reserved without one,
	 * attach that appointment so Entries can resolve session Qredits.
	 */
	async linkDocumentRegistryActToAppointment(args: {
		enpUserId: string
		fileObjectId: string
		appointmentId: string
		doconchainProjectUuid?: string | null
	}): Promise<boolean> {
		const appointmentId = args.appointmentId.trim()
		const fileObjectId = args.fileObjectId.trim()
		if (!appointmentId || !fileObjectId) return false

		const act = await this.findRegistryActForDocument({
			enpUserId: args.enpUserId,
			fileObjectId,
			appointmentId,
			doconchainProjectUuid: args.doconchainProjectUuid,
		})
		if (!act) return false
		if (act.appointmentId === appointmentId) return true

		await db
			.update(registryActs)
			.set({ appointmentId, updatedAt: new Date() })
			.where(eq(registryActs.id, act.id))
		this.scheduleEnbBackup(act.id)
		return true
	}

	/** Attach DocOnChain project UUID to the reserved registry act after Create Project. */
	async attachDoconchainProjectToRegistryAct(args: {
		enpUserId: string
		fileObjectId: string
		doconchainProjectUuid: string
		appointmentId?: string | null
		signingMode?: "live" | "pre_signed" | null
	}): Promise<void> {
		const fileObjectId = args.fileObjectId.trim()
		const projectUuid = args.doconchainProjectUuid.trim()
		if (!fileObjectId || !projectUuid) return

		const act = await this.findRegistryActForDocument({
			enpUserId: args.enpUserId,
			fileObjectId,
			appointmentId: args.appointmentId,
		})
		if (!act) return

		const parsed = parseRegistryActDescription(act.description)
		const description = registryActDescription(
			projectUuid,
			fileObjectId,
			parsed.doconchainDocumentCode,
			args.signingMode === "pre_signed"
				? "pre_signed"
				: args.signingMode === "live"
					? "live"
					: parsed.signingMode
		)
		const linkedAppointmentId = args.appointmentId?.trim() || null
		const nextAppointmentId =
			!act.appointmentId && linkedAppointmentId ? linkedAppointmentId : act.appointmentId
		if (description === act.description?.trim() && nextAppointmentId === act.appointmentId) return

		await db
			.update(registryActs)
			.set({
				description,
				...(nextAppointmentId !== act.appointmentId ? { appointmentId: nextAppointmentId } : {}),
				updatedAt: new Date(),
			})
			.where(eq(registryActs.id, act.id))
		this.scheduleEnbBackup(act.id)
	}

	private mapRegistryActToDoconchainStamp(row: typeof registryActs.$inferSelect): {
		notarialBook: DoconchainNotarialBookStampFields
		entryNumber: string
	} | null {
		const footer = resolveNotarialBookFooterFields({
			bookNo: row.bookNo,
			pageNo: row.pageNo,
			executedAt: row.executedAt,
			actNumber: row.actNumber,
			entryNumber: row.entryNumber,
		})
		if (!footer) return null

		return {
			notarialBook: {
				docNo: footer.docNo,
				pageNo: footer.pageNo,
				bookNo: footer.bookNo,
				seriesOf: footer.seriesYear,
			},
			entryNumber:
				row.entryNumber?.trim() ||
				formatEnbEntryNumber({
					actNumber: row.actNumber,
					pageNo: row.pageNo,
					executedAt: row.executedAt,
				}),
		}
	}

	private registryActDedupeKey(row: typeof registryActs.$inferSelect): string {
		// Shared live NRID = duplicate SC submission / mid-session race; keep one row.
		if (hasLiveScExternalRef(row.scExternalRef)) {
			return `nrid:${row.scExternalRef!.trim()}`
		}
		const parsed = parseRegistryActDescription(row.description)
		if (parsed.documentFileObjectId) return `file:${parsed.documentFileObjectId}`
		if (parsed.doconchainProjectUuid) return `dc:${parsed.doconchainProjectUuid}`
		return `id:${row.id}`
	}

	private scoreRegistryActRow(row: typeof registryActs.$inferSelect): number {
		const parsed = parseRegistryActDescription(row.description)
		let score = 0
		if (parsed.doconchainProjectUuid) score += 40
		if (parsed.documentFileObjectId) score += 20
		if (row.scExternalRef?.trim()) score += 80
		if (row.scStatus === "synced" || row.scStatus === "approved") score += 60
		if (row.documentUrl?.trim()) score += 30
		if (row.completionStatus === "completed") score += 10
		const parties = row.parties as { name: string }[]
		if (parties.length > 0 && parties[0]?.name !== "Pending") score += 15
		if (row.appointmentId) score += 5
		if (positiveFeePhp(row.feePhp) !== null) score += 20
		return score
	}

	private pickCanonicalRegistryActRow(
		rows: (typeof registryActs.$inferSelect)[]
	): typeof registryActs.$inferSelect {
		return rows.reduce((best, cur) => {
			const bestScore = this.scoreRegistryActRow(best)
			const curScore = this.scoreRegistryActRow(cur)
			if (curScore !== bestScore) return curScore > bestScore ? cur : best
			const bestTime = best.updatedAt?.getTime() ?? 0
			const curTime = cur.updatedAt?.getTime() ?? 0
			return curTime >= bestTime ? cur : best
		})
	}

	private dedupeRegistryActRows(
		rows: (typeof registryActs.$inferSelect)[]
	): (typeof registryActs.$inferSelect)[] {
		// QUA-220: void rows are never hidden in favour of a sibling.
		const { voidRows, dedupable } = partitionVoidRegistryActs(rows)
		const groups = new Map<string, (typeof registryActs.$inferSelect)[]>()
		for (const row of dedupable) {
			const key = this.registryActDedupeKey(row)
			const list = groups.get(key) ?? []
			list.push(row)
			groups.set(key, list)
		}
		const keep = new Set<typeof registryActs.$inferSelect>([
			...voidRows,
			...[...groups.values()].map(group => this.pickCanonicalRegistryActRow(group)),
		])
		return rows.filter(row => keep.has(row))
	}

	private mergeDuplicateRegistryActFields(
		winner: typeof registryActs.$inferSelect,
		losers: (typeof registryActs.$inferSelect)[]
	): Partial<typeof registryActs.$inferSelect> | null {
		const patch: Partial<typeof registryActs.$inferSelect> = {}
		let dirty = false

		const apply = <K extends keyof typeof registryActs.$inferSelect>(
			key: K,
			value: (typeof registryActs.$inferSelect)[K]
		) => {
			if (value === null || value === undefined) return
			if (typeof value === "string" && !value.trim()) return
			if (winner[key] === value) return
			if (winner[key] !== null && winner[key] !== undefined) {
				if (typeof winner[key] === "string" && String(winner[key]).trim()) return
			}
			patch[key] = value
			dirty = true
		}

		for (const loser of losers) {
			apply("scExternalRef", loser.scExternalRef)
			apply("documentUrl", loser.documentUrl)
			apply("scSyncedAt", loser.scSyncedAt)
			apply("scSubmittedAt", loser.scSubmittedAt)
			apply("appointmentId", loser.appointmentId)
			if (
				(winner.scStatus === "draft" || winner.scStatus === "pending_upload") &&
				(loser.scStatus === "synced" || loser.scStatus === "approved")
			) {
				apply("scStatus", loser.scStatus)
			}
			const winnerParsed = parseRegistryActDescription(winner.description)
			const loserParsed = parseRegistryActDescription(loser.description)
			if (!winnerParsed.doconchainProjectUuid && loserParsed.doconchainProjectUuid) {
				const fileId = loserParsed.documentFileObjectId ?? winnerParsed.documentFileObjectId
				if (fileId) {
					apply(
						"description",
						registryActDescription(
							loserParsed.doconchainProjectUuid,
							fileId,
							loserParsed.doconchainDocumentCode ?? winnerParsed.doconchainDocumentCode,
							loserParsed.signingMode ?? winnerParsed.signingMode
						)
					)
				}
			}
			const winnerParties = winner.parties as { name: string }[]
			const loserParties = loser.parties as { name: string }[]
			if (
				(winnerParties.length === 0 || winnerParties[0]?.name === "Pending") &&
				loserParties.length > 0 &&
				loserParties[0]?.name !== "Pending"
			) {
				apply("parties", loser.parties)
			}
		}

		let bestFee = positiveFeePhp(patch.feePhp ?? winner.feePhp)
		for (const loser of losers) {
			const fee = positiveFeePhp(loser.feePhp)
			if (fee !== null && (bestFee === null || fee > bestFee)) bestFee = fee
		}
		if (bestFee !== null && bestFee !== winner.feePhp) {
			patch.feePhp = bestFee
			dirty = true
		}

		return dirty ? patch : null
	}

	private async reassignRegistryActForeignKeys(fromId: string, toId: string): Promise<void> {
		const enbReqs = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.registryActId, fromId))

		for (const req of enbReqs) {
			const [conflict] = await db
				.select({ id: meetingEnbSignatureRequests.id })
				.from(meetingEnbSignatureRequests)
				.where(
					and(
						eq(meetingEnbSignatureRequests.registryActId, toId),
						eq(meetingEnbSignatureRequests.signerUserId, req.signerUserId)
					)
				)
				.limit(1)
			if (conflict) {
				await db
					.delete(meetingEnbSignatureRequests)
					.where(eq(meetingEnbSignatureRequests.id, req.id))
			} else {
				await db
					.update(meetingEnbSignatureRequests)
					.set({ registryActId: toId, updatedAt: new Date() })
					.where(eq(meetingEnbSignatureRequests.id, req.id))
			}
		}

		await db
			.update(enbAccessRequests)
			.set({ registryActId: toId, updatedAt: new Date() })
			.where(eq(enbAccessRequests.registryActId, fromId))
	}

	private async consolidateDuplicateRegistryActs(enpUserId: string): Promise<number> {
		const rows = await db
			.select()
			.from(registryActs)
			.where(eq(registryActs.enpUserId, enpUserId))
			.orderBy(asc(registryActs.createdAt))

		// QUA-220: void rows are never deleted, merged or overwritten by consolidation.
		const { dedupable } = partitionVoidRegistryActs(rows)
		const groups = new Map<string, (typeof registryActs.$inferSelect)[]>()
		for (const row of dedupable) {
			const key = this.registryActDedupeKey(row)
			if (key.startsWith("id:")) continue
			const list = groups.get(key) ?? []
			list.push(row)
			groups.set(key, list)
		}

		let removed = 0
		for (const group of groups.values()) {
			if (group.length <= 1) continue

			const winner = this.pickCanonicalRegistryActRow(group)
			const losers = group.filter(row => row.id !== winner.id)
			const mergePatch = this.mergeDuplicateRegistryActFields(winner, losers)
			if (mergePatch) {
				await db
					.update(registryActs)
					.set({ ...mergePatch, updatedAt: new Date() })
					.where(eq(registryActs.id, winner.id))
				this.scheduleEnbBackup(winner.id)
			}

			for (const loser of losers) {
				await this.reassignRegistryActForeignKeys(loser.id, winner.id)
				await db.delete(registryActs).where(eq(registryActs.id, loser.id))
				removed++
				this.log.log(
					`Removed duplicate registry act ${loser.actNumber} (${loser.id.slice(0, 8)}…), kept ${winner.actNumber}`
				)
			}
		}

		return removed
	}

	/** Drop reserved DocOnChain stamp rows that never received a real meeting populate. */
	private async purgeUnresolvedDoconchainStampActs(enpUserId: string): Promise<number> {
		const rows = await db.select().from(registryActs).where(eq(registryActs.enpUserId, enpUserId))

		let removed = 0
		for (const row of rows) {
			if (!isUnresolvedDoconchainStampAct(row)) continue
			// Keep stamps that are the only act for their file (still needed for live ENB numbers).
			const parsed = parseRegistryActDescription(row.description)
			const fileId = parsed.documentFileObjectId
			if (fileId) {
				const siblings = await this.findRegistryActsForDocument({
					enpUserId,
					fileObjectId: fileId,
					appointmentId: row.appointmentId,
					doconchainProjectUuid: parsed.doconchainProjectUuid,
				})
				const hasFilledSibling = siblings.some(
					s => s.id !== row.id && !isUnresolvedDoconchainStampAct(s)
				)
				if (!hasFilledSibling) continue
			}
			await db.delete(registryActs).where(eq(registryActs.id, row.id))
			removed++
		}
		return removed
	}

	/**
	 * Document-review quote fee for an IEN/REN meeting document (via QuickSign project link).
	 * Appointment docs often omit feePhp when the session is prepared without a paid quote shell.
	 */
	private async loadReviewQuoteFeeForMeetingDocument(args: {
		enpUserId: string
		fileObjectId: string
		appointmentId?: string | null
	}): Promise<{
		feePhp: number | null
		edstCount: number
		edstAmountPhp: number | null
		edstAtcCode: string | null
		feeRemarks: string | null
	} | null> {
		const fileObjectId = args.fileObjectId.trim()
		if (!fileObjectId) return null

		const baseWhere = and(
			eq(quicksignProjects.enpUserId, args.enpUserId),
			eq(quicksignProjects.documentFileObjectId, fileObjectId),
			isNull(documentReviewRequestFiles.removedAt)
		)
		const appointmentId = args.appointmentId?.trim() || null

		const selectFee = async (where: ReturnType<typeof and>) => {
			const [row] = await db
				.select({
					feePhp: documentReviewRequestFiles.feePhp,
					edstCount: documentReviewRequestFiles.edstCount,
					edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
					edstAtcCode: documentReviewRequestFiles.edstAtcCode,
					feeRemarks: documentReviewRequestFiles.feeRemarks,
				})
				.from(quicksignProjects)
				.innerJoin(
					documentReviewRequestFiles,
					eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
				)
				.where(where)
				.orderBy(desc(quicksignProjects.createdAt))
				.limit(1)
			if (!row) return null
			return {
				feePhp: typeof row.feePhp === "number" ? Math.floor(row.feePhp) : null,
				edstCount: typeof row.edstCount === "number" ? Math.max(0, Math.floor(row.edstCount)) : 0,
				edstAmountPhp:
					typeof row.edstAmountCentavos === "number" ? row.edstAmountCentavos / 100 : null,
				edstAtcCode: row.edstAtcCode?.trim() || null,
				feeRemarks: row.feeRemarks?.trim() || null,
			}
		}

		if (appointmentId) {
			const scoped = await selectFee(
				and(baseWhere, eq(quicksignProjects.appointmentId, appointmentId))
			)
			if (scoped) return scoped
		}

		return selectFee(baseWhere)
	}

	/** Repair acts that stored the wrong fee (null → default ₱500, or omitted eDST). */
	private async backfillMissingRegistryFees(enpUserId: string): Promise<number> {
		const [enpProf] = await db
			.select({ directoryBaseFeePhp: enpProfiles.directoryBaseFeePhp })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		const defaultFeePhp =
			enpProf?.directoryBaseFeePhp !== null &&
			enpProf?.directoryBaseFeePhp !== undefined &&
			enpProf.directoryBaseFeePhp > 0
				? enpProf.directoryBaseFeePhp
				: 500

		const rows = await db.select().from(registryActs).where(eq(registryActs.enpUserId, enpUserId))

		let updated = 0
		for (const row of rows) {
			if (isUnresolvedDoconchainStampAct(row)) continue

			let appointmentFee: number | null = null
			let appointmentEdstCount = 0
			let appointmentEdstAmountPhp: number | null = null
			let appointmentFeeRemarks: string | null = null
			let reviewFee: number | null = null
			let reviewEdstCount = 0
			let reviewEdstAmountPhp: number | null = null
			let reviewEdstAtcCode: string | null = null
			let reviewFeeRemarks: string | null = null
			const parsed = parseRegistryActDescription(row.description)
			if (row.appointmentId && parsed.documentFileObjectId) {
				const [docLink] = await db
					.select({
						feePhp: appointmentDocuments.feePhp,
						edstCount: appointmentDocuments.edstCount,
						edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
						edstAtcCode: appointmentDocuments.edstAtcCode,
						feeRemarks: appointmentDocuments.feeRemarks,
					})
					.from(appointmentDocuments)
					.where(
						and(
							eq(appointmentDocuments.appointmentId, row.appointmentId),
							eq(appointmentDocuments.fileObjectId, parsed.documentFileObjectId)
						)
					)
					.limit(1)
				appointmentFee = explicitFeePhp(docLink?.feePhp)
				appointmentEdstCount = docLink?.edstCount ?? 0
				appointmentEdstAmountPhp =
					typeof docLink?.edstAmountCentavos === "number" ? docLink.edstAmountCentavos / 100 : null
				appointmentFeeRemarks = docLink?.feeRemarks ?? null

				const reviewQuote = await this.loadReviewQuoteFeeForMeetingDocument({
					enpUserId,
					fileObjectId: parsed.documentFileObjectId,
					appointmentId: row.appointmentId,
				})
				reviewFee = explicitFeePhp(reviewQuote?.feePhp)
				reviewEdstCount = reviewQuote?.edstCount ?? 0
				reviewEdstAmountPhp = reviewQuote?.edstAmountPhp ?? null
				reviewEdstAtcCode = reviewQuote?.edstAtcCode ?? null
				reviewFeeRemarks = reviewQuote?.feeRemarks ?? null

				// Persist waived/quoted fee onto appointment docs that were created without it (IEN).
				if (
					appointmentFee === null &&
					reviewFee !== null &&
					docLink &&
					parsed.documentFileObjectId
				) {
					await db
						.update(appointmentDocuments)
						.set({
							feePhp: reviewFee,
							edstCount: reviewEdstCount,
							edstAmountCentavos:
								reviewEdstAmountPhp === null ? null : Math.round(reviewEdstAmountPhp * 100),
							edstAtcCode: reviewEdstAtcCode,
						})
						.where(
							and(
								eq(appointmentDocuments.appointmentId, row.appointmentId),
								eq(appointmentDocuments.fileObjectId, parsed.documentFileObjectId)
							)
						)
					appointmentFee = reviewFee
					appointmentEdstCount = reviewEdstCount
					appointmentEdstAmountPhp = reviewEdstAmountPhp
				}
			} else if (parsed.documentFileObjectId) {
				const reviewQuote = await this.loadReviewQuoteFeeForMeetingDocument({
					enpUserId,
					fileObjectId: parsed.documentFileObjectId,
				})
				reviewFee = explicitFeePhp(reviewQuote?.feePhp)
				reviewEdstCount = reviewQuote?.edstCount ?? 0
				reviewEdstAmountPhp = reviewQuote?.edstAmountPhp ?? null
				reviewEdstAtcCode = reviewQuote?.edstAtcCode ?? null
				reviewFeeRemarks = reviewQuote?.feeRemarks ?? null
			}

			const feeRemarks = resolveRegistryFeeRemarks({
				appointmentDocumentFeeRemarks: appointmentFeeRemarks,
				reviewDocumentFeeRemarks: reviewFeeRemarks,
			})
			const remarksChanged = (feeRemarks ?? null) !== (row.feeRemarks?.trim() || null)

			const hasExplicitQuote = appointmentFee !== null || reviewFee !== null
			// Keep existing positive fees unless we have an explicit quote (incl. ₱0) or eDST to fold in.
			if (
				!hasExplicitQuote &&
				positiveFeePhp(row.feePhp) !== null &&
				appointmentEdstCount <= 0 &&
				reviewEdstCount <= 0
			) {
				if (!remarksChanged) continue
				await db
					.update(registryActs)
					.set({ feeRemarks, updatedAt: new Date() })
					.where(eq(registryActs.id, row.id))
				this.scheduleEnbBackup(row.id)
				updated++
				continue
			}

			const feePhp = resolveRegistryFeePhp({
				appointmentDocumentFeePhp: appointmentFee,
				appointmentDocumentEdstCount: appointmentEdstCount,
				appointmentDocumentEdstAmountPhp: appointmentEdstAmountPhp,
				reviewDocumentFeePhp: reviewFee,
				reviewDocumentEdstCount: reviewEdstCount,
				reviewDocumentEdstAmountPhp: reviewEdstAmountPhp,
				projectDescription: row.description,
				defaultFeePhp,
			})
			if (feePhp === row.feePhp && !remarksChanged) continue

			await db
				.update(registryActs)
				.set({ feePhp, feeRemarks, updatedAt: new Date() })
				.where(eq(registryActs.id, row.id))
			this.scheduleEnbBackup(row.id)
			updated++
		}
		return updated
	}

	private async findRegistryActsForDocument(args: {
		enpUserId: string
		fileObjectId: string
		appointmentId?: string | null
		doconchainProjectUuid?: string | null
	}): Promise<(typeof registryActs.$inferSelect)[]> {
		const byId = new Map<string, typeof registryActs.$inferSelect>()
		const add = (row: typeof registryActs.$inferSelect | null | undefined) => {
			if (row) byId.set(row.id, row)
		}

		const appointmentId = args.appointmentId?.trim()
		if (appointmentId) {
			add(await this.findRegistryActForAppointmentDocument(appointmentId, args.fileObjectId))
		}

		const fileMarker = `${MEETING_FILE_DEDUPE_PREFIX}${args.fileObjectId}`
		const byFile = await db
			.select()
			.from(registryActs)
			.where(
				and(
					eq(registryActs.enpUserId, args.enpUserId),
					like(registryActs.description, `%${fileMarker}%`)
				)
			)
			.orderBy(desc(registryActs.updatedAt))
		for (const row of byFile) add(row)

		const projectUuid = args.doconchainProjectUuid?.trim()
		if (projectUuid) {
			const dcMarker = `${MEETING_DC_DEDUPE_PREFIX}${projectUuid}`
			const byProject = await db
				.select()
				.from(registryActs)
				.where(
					and(
						eq(registryActs.enpUserId, args.enpUserId),
						like(registryActs.description, `%${dcMarker}%`)
					)
				)
				.orderBy(desc(registryActs.updatedAt))
			for (const row of byProject) add(row)
		}

		return [...byId.values()]
	}

	private async findRegistryActForDocument(args: {
		enpUserId: string
		fileObjectId: string
		appointmentId?: string | null
		doconchainProjectUuid?: string | null
	}): Promise<typeof registryActs.$inferSelect | null> {
		const matches = await this.findRegistryActsForDocument(args)
		if (!matches.length) return null
		return this.pickCanonicalRegistryActRow(matches)
	}

	async hasRegistryActForAppointmentDocument(
		appointmentId: string,
		documentFileId: string
	): Promise<boolean> {
		return Boolean(await this.findRegistryActForAppointmentDocument(appointmentId, documentFileId))
	}

	/**
	 * True when a finalized (parties + completion) act already exists for this document.
	 * Reserved quote-paid shells must not short-circuit meeting populate / SC prep.
	 */
	async hasFinalizedRegistryActForAppointmentDocument(
		appointmentId: string,
		documentFileId: string
	): Promise<boolean> {
		const act = await this.findRegistryActForAppointmentDocument(appointmentId, documentFileId)
		if (!act) return false
		return !registryActNeedsMeetingPopulate(act)
	}

	/**
	 * Match a registry act to one meeting document on an appointment.
	 * Never reuse another document's act — multi-document REN/IEN meetings must get one act per file.
	 */
	private async findRegistryActForAppointmentDocument(
		appointmentId: string,
		documentFileId: string
	): Promise<typeof registryActs.$inferSelect | null> {
		const [actRows, docs] = await Promise.all([
			db.select().from(registryActs).where(eq(registryActs.appointmentId, appointmentId)),
			db
				.select({
					fileObjectId: appointmentDocuments.fileObjectId,
					edstEntryNumber: appointmentDocuments.edstEntryNumber,
				})
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, appointmentId)),
		])

		const targetDoc = docs.find(d => d.fileObjectId === documentFileId)
		return selectRegistryActRowForMeetingDocument(actRows, documentFileId, {
			edstEntryNumber: targetDoc?.edstEntryNumber,
			liveFileObjectIds: docs.map(d => d.fileObjectId),
		})
	}

	/** Map `{appointmentId}:{documentFileId}` → compliance entry label for CTC prefill. */
	async resolveEntryRequestedLabelsForAppointmentDocuments(
		pairs: Array<{ appointmentId: string; documentFileId: string }>
	): Promise<Map<string, string>> {
		const out = new Map<string, string>()
		if (pairs.length === 0) return out

		const appointmentIds = [...new Set(pairs.map(p => p.appointmentId).filter(Boolean))]
		if (appointmentIds.length === 0) return out

		const [actRows, docRows] = await Promise.all([
			db.select().from(registryActs).where(inArray(registryActs.appointmentId, appointmentIds)),
			db
				.select({
					appointmentId: appointmentDocuments.appointmentId,
					fileObjectId: appointmentDocuments.fileObjectId,
					edstEntryNumber: appointmentDocuments.edstEntryNumber,
				})
				.from(appointmentDocuments)
				.where(inArray(appointmentDocuments.appointmentId, appointmentIds)),
		])

		const actsByAppointment = new Map<string, (typeof registryActs.$inferSelect)[]>()
		for (const row of actRows) {
			if (!row.appointmentId) continue
			const list = actsByAppointment.get(row.appointmentId) ?? []
			list.push(row)
			actsByAppointment.set(row.appointmentId, list)
		}

		const docsByAppointment = new Map<
			string,
			{ fileObjectId: string; edstEntryNumber: string | null }[]
		>()
		for (const doc of docRows) {
			const list = docsByAppointment.get(doc.appointmentId) ?? []
			list.push({
				fileObjectId: doc.fileObjectId,
				edstEntryNumber: doc.edstEntryNumber,
			})
			docsByAppointment.set(doc.appointmentId, list)
		}

		for (const pair of pairs) {
			const key = `${pair.appointmentId}:${pair.documentFileId}`
			if (out.has(key)) continue

			const actRowsForApt = actsByAppointment.get(pair.appointmentId) ?? []
			if (actRowsForApt.length === 0) continue

			const docs = docsByAppointment.get(pair.appointmentId) ?? []
			const targetDoc = docs.find(d => d.fileObjectId === pair.documentFileId)
			const act =
				selectRegistryActRowForMeetingDocument(actRowsForApt, pair.documentFileId, {
					edstEntryNumber: targetDoc?.edstEntryNumber,
					liveFileObjectIds: docs.map(d => d.fileObjectId),
				}) ?? null
			if (!act) continue

			const label = formatEnbEntryRequested({
				bookNo: act.bookNo,
				entryNumber: entryNumberForRow(act),
			})
			if (label) out.set(key, label)
		}

		return out
	}

	/**
	 * Map `{appointmentId}:{documentFileId}` → registry act id + void-request state for client Registry.
	 */
	async resolveRegistryActMetaForAppointmentDocuments(
		pairs: Array<{ appointmentId: string; documentFileId: string }>
	): Promise<
		Map<
			string,
			{
				registryActId: string
				/** DocOnChain vault code of the sealed document (from the act description), when recorded. */
				doconchainDocumentCode: string | null
				voidRequest: {
					status: "pending" | "voided"
					reason: string
					requestedAt: string
					attachmentFileId: string | null
					voidReason: string | null
				} | null
			}
		>
	> {
		const out = new Map<
			string,
			{
				registryActId: string
				/** DocOnChain vault code of the sealed document (from the act description), when recorded. */
				doconchainDocumentCode: string | null
				voidRequest: {
					status: "pending" | "voided"
					reason: string
					requestedAt: string
					attachmentFileId: string | null
					voidReason: string | null
				} | null
			}
		>()
		if (pairs.length === 0) return out

		const appointmentIds = [...new Set(pairs.map(p => p.appointmentId).filter(Boolean))]
		if (appointmentIds.length === 0) return out

		const [actRows, docRows] = await Promise.all([
			db.select().from(registryActs).where(inArray(registryActs.appointmentId, appointmentIds)),
			db
				.select({
					appointmentId: appointmentDocuments.appointmentId,
					fileObjectId: appointmentDocuments.fileObjectId,
					edstEntryNumber: appointmentDocuments.edstEntryNumber,
				})
				.from(appointmentDocuments)
				.where(inArray(appointmentDocuments.appointmentId, appointmentIds)),
		])

		const actsByAppointment = new Map<string, (typeof registryActs.$inferSelect)[]>()
		for (const row of actRows) {
			if (!row.appointmentId) continue
			const list = actsByAppointment.get(row.appointmentId) ?? []
			list.push(row)
			actsByAppointment.set(row.appointmentId, list)
		}

		const docsByAppointment = new Map<
			string,
			{ fileObjectId: string; edstEntryNumber: string | null }[]
		>()
		for (const doc of docRows) {
			const list = docsByAppointment.get(doc.appointmentId) ?? []
			list.push({
				fileObjectId: doc.fileObjectId,
				edstEntryNumber: doc.edstEntryNumber,
			})
			docsByAppointment.set(doc.appointmentId, list)
		}

		for (const pair of pairs) {
			const key = `${pair.appointmentId}:${pair.documentFileId}`
			if (out.has(key)) continue

			const actRowsForApt = actsByAppointment.get(pair.appointmentId) ?? []
			if (actRowsForApt.length === 0) continue

			const docs = docsByAppointment.get(pair.appointmentId) ?? []
			const targetDoc = docs.find(d => d.fileObjectId === pair.documentFileId)
			const act =
				selectRegistryActRowForMeetingDocument(actRowsForApt, pair.documentFileId, {
					edstEntryNumber: targetDoc?.edstEntryNumber,
					liveFileObjectIds: docs.map(d => d.fileObjectId),
				}) ?? null
			if (!act) continue

			const requestReason = act.voidRequestReason?.trim() || ""
			const requestedAtIso = toIso(act.voidRequestedAt)
			const attachmentFileId = act.voidRequestAttachmentFileId ?? null
			let voidRequest: {
				status: "pending" | "voided"
				reason: string
				requestedAt: string
				attachmentFileId: string | null
				voidReason: string | null
			} | null = null

			if (act.completionStatus === "void") {
				voidRequest = {
					status: "voided",
					reason: requestReason || act.voidReason?.trim() || "Voided",
					requestedAt: requestedAtIso ?? toIso(act.updatedAt) ?? new Date().toISOString(),
					attachmentFileId,
					voidReason: act.voidReason?.trim() || null,
				}
			} else if (requestReason && requestedAtIso) {
				voidRequest = {
					status: "pending",
					reason: requestReason,
					requestedAt: requestedAtIso,
					attachmentFileId,
					voidReason: null,
				}
			}

			out.set(key, {
				registryActId: act.id,
				doconchainDocumentCode: parseRegistryActDescription(act.description).doconchainDocumentCode,
				voidRequest,
			})
		}

		return out
	}

	private async resolvePaymentStatusesForEnbAccessRequests(
		rows: Array<{
			id: string
			paymentIntentId: string | null
			requesterPaymentMethod: "cash" | "online" | null
			quotedFeePhp?: number | null
			joinedStatus: (typeof paymentIntents.$inferSelect)["status"] | null
		}>
	): Promise<Map<string, (typeof paymentIntents.$inferSelect)["status"] | null>> {
		const statusByRequestId = new Map<
			string,
			(typeof paymentIntents.$inferSelect)["status"] | null
		>()
		for (const row of rows) {
			statusByRequestId.set(row.id, row.joinedStatus ?? null)
		}

		const needsSucceededLookup = rows.filter(
			row =>
				statusByRequestId.get(row.id) !== "succeeded" &&
				(row.requesterPaymentMethod === "online" ||
					(typeof row.quotedFeePhp === "number" && row.quotedFeePhp > 0))
		)
		if (needsSucceededLookup.length === 0) return statusByRequestId

		const requestIds = needsSucceededLookup.map(row => row.id)
		const succeededRows = await db
			.select({ enbAccessRequestId: paymentIntents.enbAccessRequestId })
			.from(paymentIntents)
			.where(
				and(
					inArray(paymentIntents.enbAccessRequestId, requestIds),
					eq(paymentIntents.purpose, "ctc_request"),
					eq(paymentIntents.status, "succeeded")
				)
			)

		for (const row of succeededRows) {
			if (row.enbAccessRequestId) {
				statusByRequestId.set(row.enbAccessRequestId, "succeeded")
			}
		}

		return statusByRequestId
	}

	async listEnbAccessRequests(enpUserId: string): Promise<EnbAccessRequest[]> {
		await this.repairMislinkedEnbAccessRequestEnpIds(enpUserId)

		const rows = await db
			.select({
				request: enbAccessRequests,
				act: registryActs,
				paymentStatus: paymentIntents.status,
			})
			.from(enbAccessRequests)
			.leftJoin(registryActs, eq(enbAccessRequests.registryActId, registryActs.id))
			.leftJoin(appointments, eq(enbAccessRequests.appointmentId, appointments.id))
			.leftJoin(paymentIntents, eq(enbAccessRequests.paymentIntentId, paymentIntents.id))
			.where(
				or(
					eq(enbAccessRequests.enpUserId, enpUserId),
					eq(registryActs.enpUserId, enpUserId),
					eq(appointments.enpUserId, enpUserId)
				)
			)
			.orderBy(desc(enbAccessRequests.requestedAt))

		const paymentStatuses = await this.resolvePaymentStatusesForEnbAccessRequests(
			rows.map(({ request, paymentStatus }) => ({
				id: request.id,
				paymentIntentId: request.paymentIntentId,
				requesterPaymentMethod: request.requesterPaymentMethod,
				quotedFeePhp: request.quotedFeePhp,
				joinedStatus: paymentStatus ?? null,
			}))
		)

		return rows.map(({ request, act }) =>
			this.mapEnbAccessRequestRow(
				request,
				act?.title ?? null,
				act ? entryNumberForRow(act) : null,
				paymentStatuses.get(request.id) ?? null
			)
		)
	}

	/** Principal CTC rows used appointment.enpUserId; list by registry act owner. */
	private async repairMislinkedEnbAccessRequestEnpIds(enpUserId: string): Promise<void> {
		const rows = await db
			.select({
				id: enbAccessRequests.id,
				requestEnpUserId: enbAccessRequests.enpUserId,
				actEnpUserId: registryActs.enpUserId,
			})
			.from(enbAccessRequests)
			.innerJoin(registryActs, eq(enbAccessRequests.registryActId, registryActs.id))
			.where(eq(registryActs.enpUserId, enpUserId))

		const now = new Date()
		for (const row of rows) {
			if (row.requestEnpUserId === row.actEnpUserId) continue
			await db
				.update(enbAccessRequests)
				.set({ enpUserId: row.actEnpUserId, updatedAt: now })
				.where(eq(enbAccessRequests.id, row.id))
		}
	}

	private async assertEnbAccessRequestOwnedByEnp(
		enpUserId: string,
		request: typeof enbAccessRequests.$inferSelect
	): Promise<void> {
		if (request.registryActId) {
			await this.loadActRowForEnp(enpUserId, request.registryActId)
			return
		}
		if (request.enpUserId !== enpUserId) {
			throw new NotFoundException("ENB access request not found")
		}
	}

	private assertEnbComplianceForm(compliance: CtcComplianceForm): void {
		if (compliance.lawEnforcementCourtOrderAttached && !compliance.lawEnforcementNotes?.trim()) {
			throw new BadRequestException(
				"Describe the attached court order when the requesting party is law enforcement"
			)
		}
	}

	private normalizeStoredEnbComplianceForm(
		form: NonNullable<(typeof enbAccessRequests.$inferSelect)["enbComplianceForm"]>
	): CtcComplianceForm {
		return {
			...form,
			witnessNames: form.witnessNames ?? undefined,
			lawEnforcementNotes: form.lawEnforcementNotes ?? undefined,
		}
	}

	private buildCtcComplianceFallbackFromRequest(
		request: typeof enbAccessRequests.$inferSelect,
		act: typeof registryActs.$inferSelect
	): CtcComplianceForm {
		const parties = (act.parties ?? []) as { name: string; role: string }[]
		const principalNames =
			parties
				.filter(
					p => p.role.toLowerCase().includes("principal") || p.role.toLowerCase() === "signer"
				)
				.map(p => p.name)
				.join(", ") ||
			parties.map(p => p.name).join(", ") ||
			request.requesterName

		const witnessNames =
			parties
				.filter(p => p.role.toLowerCase().includes("witness"))
				.map(p => p.name)
				.join(", ") || undefined

		return {
			requestingPartyIdentityCheck: "E KYC (Liveness and Detection)",
			notarialActDate: act.executedAt.toISOString().slice(0, 10),
			documentType: act.title,
			principalNames: principalNames.trim() || request.requesterName,
			witnessNames: witnessNames?.trim() || undefined,
			purposeOfRequest: request.lawfulPurpose,
			entryRequested: entryNumberForRow(act),
			lawEnforcementCourtOrderAttached: false,
			lawEnforcementNotes: undefined,
			paymentMethod: request.requesterPaymentMethod ?? "cash",
		}
	}

	private async resolveCtcComplianceForGrant(
		request: typeof enbAccessRequests.$inferSelect,
		enpUserId: string,
		legacyEnpForm?: CtcComplianceForm
	): Promise<CtcComplianceForm> {
		if (request.enbComplianceForm) {
			return this.normalizeStoredEnbComplianceForm(request.enbComplianceForm)
		}
		if (legacyEnpForm) {
			return legacyEnpForm
		}
		if (request.registryActId) {
			const act = await this.loadActRowForEnp(enpUserId, request.registryActId)
			return this.buildCtcComplianceFallbackFromRequest(request, act.row)
		}
		throw new BadRequestException(
			"Requester compliance form is missing on this certified true copy request"
		)
	}

	private async assertEnbOnlinePaymentComplete(requestId: string): Promise<void> {
		const [paid] = await db
			.select({ id: paymentIntents.id })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, requestId),
					eq(paymentIntents.provider, "tlpe"),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.limit(1)
		if (!paid) {
			throw new ForbiddenException("Complete online payment before accessing this ENB entry")
		}
	}

	async createEnbAccessRequest(
		enpUserId: string,
		input: CreateEnbAccessRequest
	): Promise<EnbAccessRequest> {
		if (!input.registryActId?.trim() && !input.bookNo?.trim()) {
			throw new BadRequestException("Provide registryActId or bookNo for the ENB entry scope")
		}

		if (input.registryActId?.trim()) {
			await this.loadActRowForEnp(enpUserId, input.registryActId.trim())
		}

		await this.assertFileObjectsExist([
			input.requesterSignatureFileObjectId,
			input.identityEvidenceFileObjectId,
		])

		if (input.enbCompliance.paymentMethod !== "cash") {
			throw new BadRequestException("Physical ENB access requests must be recorded as cash payment")
		}

		this.assertEnbComplianceForm(input.enbCompliance)

		const now = new Date()
		const [row] = await db
			.insert(enbAccessRequests)
			.values({
				enpUserId,
				registryActId: input.registryActId?.trim() || null,
				bookNo: input.bookNo?.trim() || null,
				certifiedTrueCopy: false,
				requestMode: "physical",
				requesterUserId: null,
				appointmentId: null,
				documentFileObjectId: null,
				requestType: input.requestType,
				requesterName: input.requesterName.trim(),
				requesterAddress: input.requesterAddress.trim(),
				lawfulPurpose: input.lawfulPurpose.trim(),
				requesterSignatureImageData: input.requesterSignatureImageData,
				requesterSignatureFileObjectId: input.requesterSignatureFileObjectId?.trim() || null,
				identityEvidenceFileObjectId: input.identityEvidenceFileObjectId?.trim() || null,
				enbComplianceForm: {
					...input.enbCompliance,
					witnessNames: input.enbCompliance.witnessNames ?? null,
					lawEnforcementNotes: input.enbCompliance.lawEnforcementNotes ?? null,
				},
				requesterPaymentMethod: input.enbCompliance.paymentMethod,
				outcome: "pending",
				refusalReason: null,
				requestedAt: now,
				decidedAt: null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to create ENB access request")

		let actTitle: string | null = null
		let entryNumber: string | null = null
		if (row.registryActId) {
			const act = await this.loadActRowForEnp(enpUserId, row.registryActId)
			actTitle = act.row.title
			entryNumber = entryNumberForRow(act.row)
		}
		return this.mapEnbAccessRequestRow(row, actTitle, entryNumber)
	}

	/**
	 * RON-127: the ENB record a principal asks a Certified True Copy of. Only the booking client of
	 * an ended session may ask, and only for a document that has a registry entry. The request is
	 * routed to that entry's ENP (`act.enpUserId`), never to the pool.
	 */
	async resolveCtcSourceRecord(
		clientUserId: string,
		input: { appointmentId: string; documentFileId: string }
	): Promise<{
		act: typeof registryActs.$inferSelect
		entryNumber: string
		documentFileId: string
		documentDisplayName: string | null
		quicksignProjectId: string | null
	}> {
		const [apt] = await db
			.select({ id: appointments.id, status: appointments.status })
			.from(appointments)
			.where(
				and(eq(appointments.id, input.appointmentId), eq(appointments.clientUserId, clientUserId))
			)
			.limit(1)
		if (!apt) {
			throw new NotFoundException(
				"Appointment not found or you are not the client for this session"
			)
		}
		if (apt.status !== "ended") {
			throw new BadRequestException(
				"Certified true copy requests are available after the notarization session has ended"
			)
		}

		const [docLink] = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				displayName: appointmentDocuments.displayName,
			})
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, input.appointmentId),
					eq(appointmentDocuments.fileObjectId, input.documentFileId)
				)
			)
			.limit(1)
		if (!docLink) {
			throw new NotFoundException("Document not found for this appointment")
		}

		const act = await this.findRegistryActForAppointmentDocument(
			input.appointmentId,
			input.documentFileId
		)
		if (!act) {
			throw new BadRequestException(
				"The notarial registry entry is not available yet. Contact your notary if this persists."
			)
		}
		if (act.completionStatus === "void") {
			throw new BadRequestException("This notarial registry entry is void.")
		}

		const qs = await this.loadQuicksignProjectForDocument(
			act.enpUserId,
			input.documentFileId,
			act.appointmentId
		)
		return {
			act,
			entryNumber: act.entryNumber?.trim() || entryNumberForRow(act),
			documentFileId: input.documentFileId,
			documentDisplayName: docLink.displayName?.trim() || null,
			quicksignProjectId: qs?.id ?? null,
		}
	}

	async lookupEnbEntryForVirtualAccess(
		input: LookupEnbEntryForAccess
	): Promise<EnbEntryLookupResult> {
		const enpUserId = input.enpUserId.trim()
		const bookNo = input.bookNo.trim()
		const entryNumber = input.entryNumber?.trim()

		if (!(await this.userHasEnpProfile(enpUserId))) {
			throw new NotFoundException("Notary not found")
		}

		const enpName = await this.loadEnpDisplayName(enpUserId)

		if (entryNumber) {
			const [act] = await db
				.select()
				.from(registryActs)
				.where(
					and(
						eq(registryActs.enpUserId, enpUserId),
						eq(registryActs.bookNo, bookNo),
						or(eq(registryActs.entryNumber, entryNumber), eq(registryActs.actNumber, entryNumber))
					)
				)
				.limit(1)
			if (!act) {
				throw new NotFoundException(
					"No registry entry matches that book and entry number for this notary"
				)
			}

			return {
				registryActId: act.id,
				entryNumber: entryNumberForRow(act),
				bookNo: act.bookNo ?? bookNo,
				pageNo: act.pageNo,
				title: act.title,
				enpName,
				actType: act.actType,
				executedAt: toIso(act.executedAt),
			}
		}

		const [bookRow] = await db
			.select({ id: registryActs.id })
			.from(registryActs)
			.where(and(eq(registryActs.enpUserId, enpUserId), eq(registryActs.bookNo, bookNo)))
			.limit(1)
		if (!bookRow) {
			throw new NotFoundException("No entries found for that book and notary")
		}

		return {
			registryActId: null,
			entryNumber: null,
			bookNo,
			pageNo: null,
			title: null,
			enpName,
			actType: null,
			executedAt: null,
		}
	}

	async createVirtualEnbAccessRequest(
		requesterUserId: string,
		input: SubmitVirtualEnbAccessRequest
	): Promise<EnbAccessRequest> {
		await this.assertFileObjectsExist([input.identityEvidenceFileObjectId])

		await this.assertRequesterIdentityForVirtualEnbAccess(requesterUserId)

		const enpUserId = input.enpUserId.trim()
		if (!(await this.userHasEnpProfile(enpUserId))) {
			throw new NotFoundException("Notary not found")
		}
		if (requesterUserId === enpUserId) {
			throw new BadRequestException(
				"You cannot submit a virtual ENB access request to your own notarial book"
			)
		}

		let registryActId = input.registryActId?.trim() || null
		let bookNo = input.bookNo?.trim() || null
		let actTitle: string | null = null
		let entryNumber: string | null = null

		if (registryActId) {
			const act = await this.loadActRowForEnp(enpUserId, registryActId)
			bookNo = act.row.bookNo ?? bookNo
			actTitle = act.row.title
			entryNumber = entryNumberForRow(act.row)
		} else if (bookNo) {
			const lookup = await this.lookupEnbEntryForVirtualAccess({
				enpUserId,
				bookNo,
				entryNumber: input.entryNumber?.trim() || undefined,
			})
			registryActId = lookup.registryActId
			bookNo = lookup.bookNo
			actTitle = lookup.title
			entryNumber = lookup.entryNumber
		} else {
			throw new BadRequestException("Provide a registry entry or book number for this request")
		}

		if (
			input.enbCompliance.paymentMethod !== "cash" &&
			(input.requestMode ?? "virtual") === "physical"
		) {
			throw new BadRequestException("Physical ENB access requests must be recorded as cash payment")
		}

		this.assertEnbComplianceForm(input.enbCompliance)

		const pendingConditions = [
			eq(enbAccessRequests.requesterUserId, requesterUserId),
			eq(enbAccessRequests.enpUserId, enpUserId),
			eq(enbAccessRequests.requestType, input.requestType),
			eq(enbAccessRequests.certifiedTrueCopy, false),
			eq(enbAccessRequests.outcome, "pending"),
		]
		if (registryActId) {
			pendingConditions.push(eq(enbAccessRequests.registryActId, registryActId))
		} else if (bookNo) {
			pendingConditions.push(
				eq(enbAccessRequests.bookNo, bookNo),
				isNull(enbAccessRequests.registryActId)
			)
		}

		const [pending] = await db
			.select({ id: enbAccessRequests.id })
			.from(enbAccessRequests)
			.where(and(...pendingConditions))
			.limit(1)
		if (pending) {
			throw new BadRequestException("You already have a pending request for this ENB scope")
		}

		const now = new Date()
		const [row] = await db
			.insert(enbAccessRequests)
			.values({
				enpUserId,
				registryActId,
				bookNo,
				certifiedTrueCopy: false,
				requestMode: input.requestMode ?? "virtual",
				requesterUserId,
				appointmentId: null,
				documentFileObjectId: null,
				requestType: input.requestType,
				requesterName: input.requesterName.trim(),
				requesterAddress: input.requesterAddress.trim(),
				lawfulPurpose: input.lawfulPurpose.trim(),
				requesterSignatureImageData: input.signatureImageData,
				requesterSignatureFileObjectId: null,
				identityEvidenceFileObjectId: input.identityEvidenceFileObjectId?.trim() || null,
				enbComplianceForm: {
					...input.enbCompliance,
					witnessNames: input.enbCompliance.witnessNames ?? null,
					lawEnforcementNotes: input.enbCompliance.lawEnforcementNotes ?? null,
				},
				requesterPaymentMethod: input.enbCompliance.paymentMethod,
				outcome: "pending",
				refusalReason: null,
				requestedAt: now,
				decidedAt: null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to create ENB access request")

		return this.mapEnbAccessRequestRow(row, actTitle, entryNumber)
	}

	async listEnbAccessRequestsForRequester(requesterUserId: string): Promise<EnbAccessRequest[]> {
		const rows = await db
			.select({
				request: enbAccessRequests,
				act: registryActs,
				paymentStatus: paymentIntents.status,
			})
			.from(enbAccessRequests)
			.leftJoin(registryActs, eq(enbAccessRequests.registryActId, registryActs.id))
			.leftJoin(paymentIntents, eq(enbAccessRequests.paymentIntentId, paymentIntents.id))
			.where(eq(enbAccessRequests.requesterUserId, requesterUserId))
			.orderBy(desc(enbAccessRequests.requestedAt))

		const paymentStatuses = await this.resolvePaymentStatusesForEnbAccessRequests(
			rows.map(({ request, paymentStatus }) => ({
				id: request.id,
				paymentIntentId: request.paymentIntentId,
				requesterPaymentMethod: request.requesterPaymentMethod,
				quotedFeePhp: request.quotedFeePhp,
				joinedStatus: paymentStatus ?? null,
			}))
		)

		return rows.map(({ request, act }) =>
			this.mapEnbAccessRequestRow(
				request,
				act?.title ?? null,
				act ? entryNumberForRow(act) : null,
				paymentStatuses.get(request.id) ?? null
			)
		)
	}

	async getGrantedScopedEntryForRequester(
		requesterUserId: string,
		requestId: string
	): Promise<GrantedEnbScopedEntry> {
		const [request] = await db
			.select()
			.from(enbAccessRequests)
			.where(
				and(
					eq(enbAccessRequests.id, requestId),
					eq(enbAccessRequests.requesterUserId, requesterUserId)
				)
			)
			.limit(1)
		if (!request) throw new NotFoundException("ENB access request not found")
		if (request.certifiedTrueCopy) {
			throw new BadRequestException(
				"Certified true copy access is available through your Signed documents"
			)
		}
		if (request.outcome !== "granted") {
			throw new BadRequestException("Entry access is only available for granted requests")
		}
		if (request.requesterPaymentMethod === "online") {
			await this.assertEnbOnlinePaymentComplete(request.id)
		}

		if (request.registryActId) {
			const [act] = await db
				.select({
					id: registryActs.id,
					actNumber: registryActs.actNumber,
					entryNumber: registryActs.entryNumber,
					actType: registryActs.actType,
					title: registryActs.title,
					parties: registryActs.parties,
					executedAt: registryActs.executedAt,
					bookNo: registryActs.bookNo,
					pageNo: registryActs.pageNo,
					documentUrl: registryActs.documentUrl,
				})
				.from(registryActs)
				.where(
					and(
						eq(registryActs.id, request.registryActId),
						eq(registryActs.enpUserId, request.enpUserId)
					)
				)
				.limit(1)
			if (!act) throw new NotFoundException("Registry entry not found for this request")

			return {
				requestId: request.id,
				requestType: request.requestType,
				bookNo: act.bookNo ?? request.bookNo,
				entries: [
					{
						registryActId: act.id,
						entryNumber: entryNumberForActFields(act),
						bookNo: act.bookNo,
						pageNo: act.pageNo,
						title: act.title,
						actType: act.actType,
						parties: act.parties ?? [],
						executedAt: act.executedAt.toISOString(),
						hasDocument: Boolean(act.documentUrl),
					},
				],
			}
		}

		if (!request.bookNo?.trim()) {
			throw new BadRequestException("This request has no book or entry scope")
		}

		const bookRows = await db
			.select({
				id: registryActs.id,
				actType: registryActs.actType,
				title: registryActs.title,
				parties: registryActs.parties,
				executedAt: registryActs.executedAt,
				bookNo: registryActs.bookNo,
				pageNo: registryActs.pageNo,
				documentUrl: registryActs.documentUrl,
				actNumber: registryActs.actNumber,
				entryNumber: registryActs.entryNumber,
			})
			.from(registryActs)
			.where(
				and(eq(registryActs.enpUserId, request.enpUserId), eq(registryActs.bookNo, request.bookNo))
			)
			.orderBy(asc(registryActs.executedAt), asc(registryActs.actNumber))

		return {
			requestId: request.id,
			requestType: request.requestType,
			bookNo: request.bookNo,
			entries: bookRows.map(act => ({
				registryActId: act.id,
				entryNumber: entryNumberForActFields(act),
				bookNo: act.bookNo,
				pageNo: act.pageNo,
				title: act.title,
				actType: act.actType,
				parties: act.parties ?? [],
				executedAt: act.executedAt.toISOString(),
				hasDocument: Boolean(act.documentUrl),
			})),
		}
	}

	async viewGrantedEnbForRequester(
		requesterUserId: string,
		input: ViewGrantedEnbInput
	): Promise<ViewGrantedEnbResult> {
		const [req] = await db
			.select()
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, input.requestId.trim()))
			.limit(1)
		if (!req) throw new NotFoundException("ENB access request not found")
		if (req.requesterUserId !== requesterUserId) {
			throw new ForbiddenException("You may only view ENB entries for your own access requests")
		}
		if (req.certifiedTrueCopy) {
			throw new BadRequestException(
				"Certified true copy requests are fulfilled on the Signed documents page"
			)
		}
		if (req.outcome !== "granted") {
			throw new BadRequestException("ENB access has not been granted yet")
		}
		if (!req.decidedAt) {
			throw new BadRequestException("This granted request is missing a decision timestamp")
		}

		const bookNo = req.bookNo?.trim()
		if (!bookNo) {
			throw new BadRequestException("This request is not linked to a notarial book")
		}

		const scope = req.registryActId ? ("entry" as const) : ("book" as const)
		const conditions = [eq(registryActs.enpUserId, req.enpUserId), eq(registryActs.bookNo, bookNo)]
		if (req.registryActId) {
			conditions.push(eq(registryActs.id, req.registryActId))
		}

		const whereClause = and(...conditions)
		const [summaryRow] = await db
			.select({
				actCount: count(registryActs.id),
				firstActAt: sql<Date | null>`min(${registryActs.executedAt})`,
				lastActAt: sql<Date | null>`max(${registryActs.executedAt})`,
			})
			.from(registryActs)
			.where(whereClause)

		const actCount = Number(summaryRow?.actCount ?? 0)
		if (actCount === 0) {
			throw new NotFoundException("No registry entries found for this granted access scope")
		}

		const limit = scope === "entry" ? 1 : input.limit
		const offset = scope === "entry" ? 0 : input.offset

		const rows = await db
			.select()
			.from(registryActs)
			.where(whereClause)
			.orderBy(asc(registryActs.executedAt), asc(registryActs.actNumber))
			.limit(limit)
			.offset(offset)

		const enpName = await this.loadEnpDisplayName(req.enpUserId)
		const entryNumber = scope === "entry" && rows[0] ? entryNumberForRow(rows[0]) : null

		return {
			requestId: req.id,
			requestType: req.requestType,
			grantedAt: req.decidedAt.toISOString(),
			scope,
			entryNumber,
			enpUserId: req.enpUserId,
			enpName,
			bookNo,
			actCount,
			firstActAt: toIso(summaryRow?.firstActAt),
			lastActAt: toIso(summaryRow?.lastActAt),
			entries: rows.map(row => ({
				id: row.id,
				actNumber: row.actNumber,
				actType: row.actType,
				title: row.title,
				parties: row.parties as { name: string; role: string }[],
				executedAt: executedAtToIso(row.executedAt),
				bookNo: row.bookNo,
				pageNo: row.pageNo,
				feePhp: row.feePhp,
				scStatus: row.scStatus,
				hasDocument: Boolean(row.documentUrl?.trim()),
			})),
		}
	}

	async decideEnbAccessRequest(
		enpUserId: string,
		input: DecideEnbAccessRequest
	): Promise<EnbAccessRequest> {
		const [existing] = await db
			.select()
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, input.id))
			.limit(1)
		if (!existing) throw new NotFoundException("ENB access request not found")
		await this.assertEnbAccessRequestOwnedByEnp(enpUserId, existing)
		if (existing.certifiedTrueCopy) {
			throw new BadRequestException(LEGACY_CTC_READ_ONLY_MESSAGE)
		}
		if (existing.registryActId && existing.enpUserId !== enpUserId) {
			const { row: act } = await this.loadActRowForEnp(enpUserId, existing.registryActId)
			await db
				.update(enbAccessRequests)
				.set({ enpUserId: act.enpUserId, updatedAt: new Date() })
				.where(eq(enbAccessRequests.id, existing.id))
		}
		if (existing.outcome !== "pending") {
			throw new BadRequestException("This request has already been decided")
		}
		if (input.outcome === "refused" && !input.refusalReason?.trim()) {
			throw new BadRequestException("Refusal reason is required when denying a request")
		}

		if (
			input.outcome === "granted" &&
			existing.certifiedTrueCopy &&
			(existing.quotedFeePhp === null || existing.quotedFeePhp <= 0)
		) {
			throw new BadRequestException(
				"Send a certified true copy fee quote before granting this request"
			)
		}

		// CTC: quote + successful payment (wallet or online) required before grant.
		if (input.outcome === "granted" && existing.certifiedTrueCopy) {
			const [paid] = await db
				.select({ id: paymentIntents.id })
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.enbAccessRequestId, existing.id),
						eq(paymentIntents.purpose, "ctc_request"),
						eq(paymentIntents.status, "succeeded")
					)
				)
				.limit(1)
			if (!paid) {
				throw new BadRequestException(
					this.quoteEinvoice.isEnabled()
						? "Client must pay the certified true copy e-invoice before you can grant this request"
						: "Client must pay the quoted fee from their QLegal Wallet before you can grant this certified true copy"
				)
			}
		}

		// Non-CTC ENB access: when requester chose online payment, require success before granting.
		if (
			input.outcome === "granted" &&
			!existing.certifiedTrueCopy &&
			existing.requesterPaymentMethod === "online"
		) {
			const [paid] = await db
				.select({ id: paymentIntents.id })
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.enbAccessRequestId, existing.id),
						eq(paymentIntents.provider, "tlpe"),
						eq(paymentIntents.status, "succeeded")
					)
				)
				.limit(1)
			if (!paid) {
				throw new BadRequestException(
					"Online payment must be completed before granting this ENB access request"
				)
			}
		}

		if (input.outcome === "granted" && !input.enpSignatureImageData?.trim()) {
			throw new BadRequestException(
				"Electronic Notary Public signature is required before granting ENB access"
			)
		}

		const ctcComplianceForGrant =
			existing.certifiedTrueCopy && input.outcome === "granted"
				? await this.resolveCtcComplianceForGrant(existing, enpUserId, input.ctcCompliance)
				: null

		if (ctcComplianceForGrant) {
			this.assertEnbComplianceForm(ctcComplianceForGrant)
		}

		const now = new Date()
		const [row] = await db
			.update(enbAccessRequests)
			.set({
				outcome: input.outcome,
				refusalReason: input.outcome === "refused" ? (input.refusalReason?.trim() ?? null) : null,
				enpSignatureImageData:
					input.outcome === "granted"
						? (input.enpSignatureImageData?.trim() ?? null)
						: existing.enpSignatureImageData,
				ctcComplianceForm: ctcComplianceForGrant
					? {
							requestingPartyIdentityCheck:
								ctcComplianceForGrant.requestingPartyIdentityCheck.trim(),
							notarialActDate: ctcComplianceForGrant.notarialActDate.trim(),
							documentType: ctcComplianceForGrant.documentType.trim(),
							principalNames: ctcComplianceForGrant.principalNames.trim(),
							witnessNames: ctcComplianceForGrant.witnessNames?.trim() || null,
							purposeOfRequest: ctcComplianceForGrant.purposeOfRequest.trim(),
							entryRequested: ctcComplianceForGrant.entryRequested.trim(),
							lawEnforcementCourtOrderAttached:
								ctcComplianceForGrant.lawEnforcementCourtOrderAttached,
							lawEnforcementNotes: ctcComplianceForGrant.lawEnforcementNotes?.trim() || null,
							paymentMethod: ctcComplianceForGrant.paymentMethod,
						}
					: existing.ctcComplianceForm,
				decidedAt: now,
				updatedAt: now,
			})
			.where(eq(enbAccessRequests.id, input.id))
			.returning()
		if (!row) throw new NotFoundException("ENB access request not found")

		if (row.certifiedTrueCopy && row.outcome === "refused") {
			await this.quoteEinvoice.supersedeOpen(
				{ enbAccessRequestId: row.id },
				"Certified true copy request refused"
			)
		}

		let actTitle: string | null = null
		let entryNumber: string | null = null
		if (row.registryActId) {
			const act = await this.loadActRowForEnp(enpUserId, row.registryActId)
			actTitle = act.row.title
			entryNumber = entryNumberForRow(act.row)
		}
		return this.mapEnbAccessRequestRow(row, actTitle, entryNumber)
	}

	async sendCtcQuote(enpUserId: string, input: SendCtcQuote): Promise<EnbAccessRequest> {
		const [existing] = await db
			.select()
			.from(enbAccessRequests)
			.where(eq(enbAccessRequests.id, input.id))
			.limit(1)
		if (!existing) throw new NotFoundException("Certified true copy request not found")
		await this.assertEnbAccessRequestOwnedByEnp(enpUserId, existing)
		if (!existing.certifiedTrueCopy) {
			throw new BadRequestException("Quotes apply only to certified true copy requests")
		}
		// RON-124: the earlier flow is read-only; nothing below runs for a new quote any more.
		if (existing.certifiedTrueCopy) throw new BadRequestException(LEGACY_CTC_READ_ONLY_MESSAGE)
		if (existing.outcome !== "pending") {
			throw new BadRequestException("This request has already been decided")
		}
		const [paid] = await db
			.select({ id: paymentIntents.id })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.enbAccessRequestId, existing.id),
					eq(paymentIntents.status, "succeeded")
				)
			)
			.limit(1)
		if (paid) {
			throw new BadRequestException("Cannot change the quote after payment has succeeded")
		}

		const feePhp = Math.floor(input.feePhp)
		if (feePhp < 1) {
			throw new BadRequestException("Quote fee must be at least ₱1")
		}
		await this.quoteEinvoice.assertCanInvoiceCtcQuote(existing.enpUserId, existing.appointmentId)

		const now = new Date()
		const quoteVatApplied = await resolveEnpQuoteVatApplied(existing.enpUserId)
		const [row] = await db
			.update(enbAccessRequests)
			.set({
				quotedFeePhp: feePhp,
				quoteSentAt: now,
				quoteVatApplied,
				updatedAt: now,
			})
			.where(eq(enbAccessRequests.id, input.id))
			.returning()
		if (!row) throw new NotFoundException("Certified true copy request not found")

		if (this.quoteEinvoice.isEnabled()) {
			try {
				await this.quoteEinvoice.issueForCtc(row.id)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.error(`e-Snapped CTC e-invoice failed for request ${row.id}: ${msg}`)
			}
		}

		if (row.requesterUserId) {
			this.events.emitToUser(row.requesterUserId, "signed:ctc-payment-updated", {
				requestId: row.id,
				status: "quote_sent" as const,
			})
		}

		let actTitle: string | null = null
		let entryNumber: string | null = null
		if (row.registryActId) {
			const act = await this.loadActRowForEnp(enpUserId, row.registryActId)
			actTitle = act.row.title
			entryNumber = entryNumberForRow(act.row)
		}
		return this.mapEnbAccessRequestRow(row, actTitle, entryNumber)
	}

	async getProtestProceedings(
		enpUserId: string,
		registryActId: string
	): Promise<ProtestProceedings | null> {
		const act = await this.loadActRowForEnp(enpUserId, registryActId)
		if (act.row.actType !== "protest") {
			throw new BadRequestException("Protest proceedings apply only to protest act types")
		}
		const [row] = await db
			.select()
			.from(registryProtestProceedings)
			.where(eq(registryProtestProceedings.registryActId, registryActId))
			.limit(1)
		if (!row) return null
		return this.mapProtestProceedingsRow(row)
	}

	async upsertProtestProceedings(
		enpUserId: string,
		input: UpsertProtestProceedings
	): Promise<ProtestProceedings> {
		const act = await this.loadActRowForEnp(enpUserId, input.registryActId)
		if (act.row.actType !== "protest") {
			throw new BadRequestException("Protest proceedings apply only to protest act types")
		}

		const now = new Date()
		const values = {
			demandBy: input.demandBy?.trim() || null,
			demandWhen: input.demandWhen?.trim() || null,
			demandWhere: input.demandWhere?.trim() || null,
			sumDemanded: input.sumDemanded?.trim() || null,
			presented: input.presented ?? null,
			presentationNotes: input.presentationNotes?.trim() || null,
			notices: input.notices ?? [],
			otherFacts: input.otherFacts?.trim() || null,
			updatedAt: now,
		}

		const [row] = await db
			.insert(registryProtestProceedings)
			.values({
				registryActId: input.registryActId,
				...values,
				createdAt: now,
			})
			.onConflictDoUpdate({
				target: registryProtestProceedings.registryActId,
				set: values,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to save protest proceedings")
		return this.mapProtestProceedingsRow(row)
	}

	private mapProtestProceedingsRow(
		row: typeof registryProtestProceedings.$inferSelect
	): ProtestProceedings {
		return {
			registryActId: row.registryActId,
			demandBy: row.demandBy,
			demandWhen: row.demandWhen,
			demandWhere: row.demandWhere,
			sumDemanded: row.sumDemanded,
			presented: row.presented,
			presentationNotes: row.presentationNotes,
			notices: row.notices ?? [],
			otherFacts: row.otherFacts,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	private mapEnbAccessRequestRow(
		row: typeof enbAccessRequests.$inferSelect,
		registryActTitle: string | null,
		entryNumber: string | null,
		ctcPaymentStatus: (typeof paymentIntents.$inferSelect)["status"] | null = null
	): EnbAccessRequest {
		return {
			id: row.id,
			enpUserId: row.enpUserId,
			registryActId: row.registryActId,
			bookNo: row.bookNo,
			requestType: row.requestType,
			requestMode: row.requestMode ?? null,
			certifiedTrueCopy: row.certifiedTrueCopy,
			requesterUserId: row.requesterUserId,
			appointmentId: row.appointmentId,
			documentFileObjectId: row.documentFileObjectId,
			requesterName: row.requesterName,
			requesterAddress: row.requesterAddress,
			lawfulPurpose: row.lawfulPurpose,
			requesterSignatureImageData: row.requesterSignatureImageData ?? null,
			requesterSignatureFileObjectId: row.requesterSignatureFileObjectId,
			identityEvidenceFileObjectId: row.identityEvidenceFileObjectId,
			enbComplianceForm: row.enbComplianceForm
				? {
						...row.enbComplianceForm,
						witnessNames: row.enbComplianceForm.witnessNames ?? undefined,
						lawEnforcementNotes: row.enbComplianceForm.lawEnforcementNotes ?? undefined,
					}
				: null,
			requesterPaymentMethod: row.requesterPaymentMethod ?? null,
			quotedFeePhp: row.quotedFeePhp ?? null,
			quoteSentAt: row.quoteSentAt?.toISOString() ?? null,
			paymentIntentId: row.paymentIntentId ?? null,
			ctcPaymentStatus,
			outcome: row.outcome,
			refusalReason: row.refusalReason,
			enpSignatureImageData: row.enpSignatureImageData ?? null,
			ctcComplianceForm: row.ctcComplianceForm
				? {
						...row.ctcComplianceForm,
						witnessNames: row.ctcComplianceForm.witnessNames ?? undefined,
						lawEnforcementNotes: row.ctcComplianceForm.lawEnforcementNotes ?? undefined,
					}
				: null,
			requestedAt: row.requestedAt.toISOString(),
			decidedAt: row.decidedAt?.toISOString() ?? null,
			registryActTitle,
			entryNumber,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	private async assertFileObjectsExist(fileObjectIds: (string | undefined)[]): Promise<void> {
		for (const id of fileObjectIds) {
			const trimmed = id?.trim()
			if (!trimmed) continue
			const [file] = await db
				.select({ id: fileObjects.id })
				.from(fileObjects)
				.where(eq(fileObjects.id, trimmed))
				.limit(1)
			if (!file) throw new BadRequestException(`File ${trimmed} not found`)
		}
	}

	private async loadEnpDisplayName(enpUserId: string): Promise<string> {
		const [prof] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return prof ? formatEnpPartyName(prof) : "Notary"
	}

	private async assertRequesterIdentityForVirtualEnbAccess(requesterUserId: string): Promise<void> {
		await expireIdentityIfNeeded(requesterUserId)
		const [client] = await db
			.select({ identityStatus: clientProfiles.identityStatus })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, requesterUserId))
			.limit(1)
		if (!client) return
		if (client.identityStatus !== "verified") {
			throw new BadRequestException(
				"Complete identity verification on your Profile before submitting a virtual ENB access request"
			)
		}
	}
}

/** T-015: a corrected copy's Supreme Court upload is waiting or failed. */
export function isScReuploadStatus(status: string | null | undefined): boolean {
	return status === "reupload_pending" || status === "reupload_failed"
}
