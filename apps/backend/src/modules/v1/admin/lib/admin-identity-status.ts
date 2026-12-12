import type { AdminUser } from "@repo/contracts"

import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { resolveEffectiveIdentityStatus } from "@/modules/v1/auth-profile/lib/resolve-effective-identity-status"

import type { HypervergeAdminStatus } from "../../onboarding/lib/map-hyperverge-admin-status"

function rawHasMissingHypervergeRecord(raw: unknown): boolean {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false
	const record = raw as Record<string, unknown>
	return (
		record.lastReconcileSkip === "transaction_not_found" ||
		record.kycArtifactsUnavailable === "transaction_not_found"
	)
}

type DbIdentityStatus = "unverified" | "pending" | "verified" | "failed"

type IdentityProfile = {
	identityStatus: DbIdentityStatus
}

/** Map ENP/client HyperVerge identity onto the admin Users / identity-audit status enum. */
export function resolveAdminIdentityStatus(
	enp: IdentityProfile | null | undefined,
	client: IdentityProfile | null | undefined
): AdminUser["identityStatus"] {
	const effective = resolveEffectiveIdentityStatus({ enp, client }).status
	switch (effective) {
		case "pending":
			return "pending"
		case "verified":
			return "verified"
		case "failed":
			return "rejected"
		default:
			return "unverified"
	}
}

export function userHasVerifiedIdentity(
	enp: IdentityProfile | null | undefined,
	client: IdentityProfile | null | undefined
): boolean {
	return resolveAdminIdentityStatus(enp, client) === "verified"
}

/** Admin statuses that count as a final "rejected" decision on a KYC attempt. */
const REJECTED_ADMIN_STATUSES: ReadonlySet<HypervergeAdminStatus> = new Set([
	"rejected",
	"manually_declined",
])

/**
 * Per user, the most recent time a (non-liveness) KYC attempt was decided as rejected.
 * `decidedAt` is the attempt's last status change (`updated_at`), i.e. when the rejection landed.
 */
export function latestRejectionAtByUser(
	txns: ReadonlyArray<{
		userId: string
		workflowRaw: unknown
		adminStatus: HypervergeAdminStatus
		decidedAt: Date
	}>
): Map<string, Date> {
	const out = new Map<string, Date>()
	for (const t of txns) {
		if (!REJECTED_ADMIN_STATUSES.has(t.adminStatus)) continue
		if (isLivenessWorkflowKind(workflowKindFromTxnRaw(t.workflowRaw))) continue
		const prev = out.get(t.userId)
		if (!prev || t.decidedAt > prev) out.set(t.userId, t.decidedAt)
	}
	return out
}

/**
 * Stale HyperVerge starts stay `started` / in_progress forever when the user never finishes them.
 * Drop those from the admin KYC queue when they are superseded by a later outcome:
 * - the user already verified on a later attempt, or
 * - the user was rejected after the attempt was started (`createdAt <= latestRejectionAt`).
 * An in-progress attempt started AFTER the latest rejection (a genuine retry) is kept.
 */
export function shouldIncludeIdentityAuditTxn(input: {
	workflowRaw: unknown
	adminStatus: HypervergeAdminStatus
	userVerified: boolean
	/** When the attempt was started. */
	createdAt?: Date
	/** Latest rejection time for this user across their KYC attempts, if any. */
	latestRejectionAt?: Date | null
}): boolean {
	if (isLivenessWorkflowKind(workflowKindFromTxnRaw(input.workflowRaw))) return false
	// HyperVerge Results no longer has this ID — Sync cannot resolve it; hide from the KYC queue.
	if (rawHasMissingHypervergeRecord(input.workflowRaw)) return false
	if (input.adminStatus === "in_progress") {
		if (input.userVerified) return false
		if (input.createdAt && input.latestRejectionAt && input.createdAt <= input.latestRejectionAt) {
			return false
		}
	}
	return true
}

/** Matches the identity-audit "waiting" tab status check (needs KYC review). */
export function isWaitingIdentityAuditStatus(status: HypervergeAdminStatus): boolean {
	return status === "needs_review" || status === "pending" || status === "in_progress"
}

/**
 * Dashboard "Pending Verifications" — same cases as identity-audit waiting queue:
 * included by {@link shouldIncludeIdentityAuditTxn}, and either waiting status or a
 * HyperVerge manual decision ready to sync.
 */
export function countsAsPendingVerification(input: {
	workflowRaw: unknown
	adminStatus: HypervergeAdminStatus
	userVerified: boolean
	createdAt?: Date
	latestRejectionAt?: Date | null
	hvDecisionReady: boolean
}): boolean {
	if (!shouldIncludeIdentityAuditTxn(input)) return false
	return isWaitingIdentityAuditStatus(input.adminStatus) || input.hvDecisionReady
}
