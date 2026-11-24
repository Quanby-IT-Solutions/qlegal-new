import type { AdminUser } from "@repo/contracts"

import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { resolveEffectiveIdentityStatus } from "@/modules/v1/auth-profile/lib/resolve-effective-identity-status"

import type { HypervergeAdminStatus } from "../../onboarding/lib/map-hyperverge-admin-status"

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

/**
 * Stale HyperVerge starts stay `started` / in_progress after the user already verified
 * on a later attempt. Drop those from the admin KYC queue.
 */
export function shouldIncludeIdentityAuditTxn(input: {
	workflowRaw: unknown
	adminStatus: HypervergeAdminStatus
	userVerified: boolean
}): boolean {
	if (isLivenessWorkflowKind(workflowKindFromTxnRaw(input.workflowRaw))) return false
	if (input.adminStatus === "in_progress" && input.userVerified) return false
	return true
}
