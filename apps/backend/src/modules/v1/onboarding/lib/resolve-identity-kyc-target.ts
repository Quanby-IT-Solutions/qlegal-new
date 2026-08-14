import type { clientProfiles, enpProfiles, users } from "@repo/db/schema"

import { qlegalRoleFromProfiles } from "@/modules/v1/auth-profile/lib/effective-app-role"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]
type EnpRow = typeof enpProfiles.$inferSelect
type ClientRow = typeof clientProfiles.$inferSelect

/** Which workspace Profile KYC should update for dual-profile users. */
export type IdentityKycTarget = "enp" | "client"

/**
 * Clients (including dual-profile users still on the client app role) do not pay tokens.
 * Only the effective ENP role is token-gated for identity KYC.
 */
export function resolveIdentityKycTarget(
	platformRole: PlatformRole,
	enp: EnpRow | undefined,
	client: ClientRow | undefined
): IdentityKycTarget | null {
	const role = qlegalRoleFromProfiles(platformRole, enp, client)
	if (role === "enp") return "enp"
	if (client) return "client"
	if (enp) return "enp"
	return null
}

export function identityKycRequiresToken(target: IdentityKycTarget | null): boolean {
	return target === "enp"
}
