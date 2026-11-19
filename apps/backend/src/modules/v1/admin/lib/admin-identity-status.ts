import type { AdminUser } from "@repo/contracts"

import { resolveEffectiveIdentityStatus } from "@/modules/v1/auth-profile/lib/resolve-effective-identity-status"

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
