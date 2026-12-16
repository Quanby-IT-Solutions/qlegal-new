import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"

import { isUndecidedHypervergeStatus } from "../hyperverge-status-mapping"
import { extractHypervergeApplicationStatus } from "./extract-hyperverge-application-status"
import { isAdminManualIdentityRaw } from "./manual-identity-txn"
import {
	isHypervergeAttemptCancelledStatus,
	isKycTxnBeforeIdentityLapse,
} from "./resolve-hyperverge-identity-profile-update"

/** Audit event written when a super admin approves a declined KYC record. */
export const ADMIN_KYC_APPROVE_AUDIT_EVENT = "admin_identity_audit_approved"

/**
 * The status the approval is applied and forwarded with. It is the same status a HyperVerge
 * reviewer's approval carries, so the facility and Hyper Bot treat it as a manual approval.
 */
export const ADMIN_KYC_APPROVE_STATUS = "manually_approved"

export const ADMIN_KYC_APPROVE_REASON_MAX = 2000

export type AdminKycApproveBlock =
	| "not_kyc_record"
	| "manual_id_record"
	| "liveness_check"
	| "not_declined"
	| "cancelled_attempt"
	| "blocklisted"

export type AdminKycApproveTxn = {
	status: string
	source?: string | null
	hvTransactionId: string | null
	rawResponseJson: unknown
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

const BLOCK_MESSAGES: Record<AdminKycApproveBlock, string> = {
	not_kyc_record: "This record has no HyperVerge KYC transaction to approve.",
	manual_id_record: "This is a manual ID record, not a HyperVerge KYC decision.",
	liveness_check: "Liveness checks cannot be approved here.",
	not_declined: "Only declined or manually declined KYC records can be approved.",
	cancelled_attempt: "The user cancelled this attempt. There is no decline to approve.",
	blocklisted: "HyperVerge blocklisted this identity. It cannot be approved here.",
}

export function adminKycApproveBlockMessage(block: AdminKycApproveBlock): string {
	return BLOCK_MESSAGES[block]
}

/**
 * Whether a super admin may approve this KYC record: a HyperVerge onboarding KYC whose recorded
 * decision is a decline (auto or manual). Cancelled, undecided, approved, under-review, liveness,
 * manual-ID and blocklisted records are refused.
 */
/**
 * HyperVerge's blocklist rejected this identity. Same rule as `dedupeRejectedByBlocklist` in
 * apply-dedupe-outcome-from-kyc (kept here so this check does not load the HyperVerge client).
 */
function blocklistedByHyperverge(raw: unknown): boolean {
	return (
		isRecord(raw) &&
		isRecord(raw.dedupeReview) &&
		raw.dedupeReview.status === "rejected" &&
		raw.dedupeReview.blocklisted === true
	)
}

export function adminKycApproveBlockFor(txn: AdminKycApproveTxn): AdminKycApproveBlock | null {
	if (!txn.hvTransactionId?.trim()) return "not_kyc_record"
	if (txn.source === "admin_manual" || isAdminManualIdentityRaw(txn.rawResponseJson)) {
		return "manual_id_record"
	}
	if (isLivenessWorkflowKind(workflowKindFromTxnRaw(txn.rawResponseJson))) return "liveness_check"
	if (txn.status !== "fail") return "not_declined"
	const applicationStatus = extractHypervergeApplicationStatus(txn.rawResponseJson)
	if (!applicationStatus) return "not_declined"
	if (isHypervergeAttemptCancelledStatus(applicationStatus)) return "cancelled_attempt"
	if (isUndecidedHypervergeStatus(applicationStatus)) return "not_declined"
	if (blocklistedByHyperverge(txn.rawResponseJson)) return "blocklisted"
	return null
}

export function isAdminKycApprovable(txn: AdminKycApproveTxn): boolean {
	return adminKycApproveBlockFor(txn) === null
}

/** True when the user's identity was reset after this attempt began, so it must not verify them. */
export function kycAttemptPredatesIdentityLapse(
	txnCreatedAt: Date | null | undefined,
	identityLastExpiredAt: Date | null | undefined
): boolean {
	return isKycTxnBeforeIdentityLapse(txnCreatedAt, identityLastExpiredAt)
}

export type AdminKycDecisionHistoryEntry = {
	action: "admin_approved"
	previousStatus: string
	previousApplicationStatus: string | null
	previousReviewedAt: string | null
	previousIdentityStatus: string | null
	appliedStatus: typeof ADMIN_KYC_APPROVE_STATUS
	actorUserId: string
	at: string
	reason: string
}

/** Appends one entry to `adminDecisionHistory` on the stored KYC payload, keeping earlier ones. */
export function appendAdminDecisionHistory(
	raw: unknown,
	entry: AdminKycDecisionHistoryEntry
): Record<string, unknown> {
	const prior = isRecord(raw) ? raw : {}
	const history = Array.isArray(prior.adminDecisionHistory) ? prior.adminDecisionHistory : []
	return { ...prior, adminDecisionHistory: [...history, entry] }
}
