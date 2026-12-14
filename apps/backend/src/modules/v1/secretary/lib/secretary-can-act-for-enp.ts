import { and, eq, isNull } from "drizzle-orm"

import { enpProfiles, secretarySubOrgMemberships, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { enpInSecretaryOrg } from "./enp-in-secretary-org"

async function secretaryCoversEnp(
	secretaryUserId: string,
	enpUserId: string,
	opts: { enpSecretaryOnly: boolean }
): Promise<boolean> {
	const secretaryId = secretaryUserId.trim()
	const enpId = enpUserId.trim()
	if (!secretaryId || !enpId) return false

	const [row] = await db
		.select({ enpUserId: enpProfiles.userId })
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryId),
				eq(enpProfiles.userId, enpId),
				isNull(users.deletedAt),
				opts.enpSecretaryOnly ? eq(secretarySubOrgMemberships.kind, "enp") : undefined
			)
		)
		.limit(1)

	return Boolean(row)
}

/** ENP Secretary acting for an ENP in their sub-org (signing prep, uploads, files, messaging). */
export async function secretaryCanActForEnp(
	secretaryUserId: string,
	enpUserId: string
): Promise<boolean> {
	return secretaryCoversEnp(secretaryUserId, enpUserId, { enpSecretaryOnly: true })
}

/**
 * Whether a secretary (ENP or Enterprise kind) covers this ENP. Despite the name, this is the
 * coverage check behind both views and writes: it lets the secretary read the ENP's appointments
 * and reviews and, through `resolveRegistryEnpUserId`, operate the ENP's notarial register
 * (create/void acts, SC sync, ENB access, monthly book). Those writes are audited under the
 * secretary's own account with the ENP they acted for. The one exception is the ENP's register
 * signature, which only the ENP may change.
 */
export async function secretaryCanViewForEnp(
	secretaryUserId: string,
	enpUserId: string
): Promise<boolean> {
	return secretaryCoversEnp(secretaryUserId, enpUserId, { enpSecretaryOnly: false })
}

/** RON-160: every active ENP the secretary covers (ENP or Enterprise membership), with names. */
export async function secretaryCoveredEnps(secretaryUserId: string): Promise<
	Array<{
		enpUserId: string
		prefix: string | null
		firstName: string
		lastName: string
		suffix: string | null
	}>
> {
	const secretaryId = secretaryUserId.trim()
	if (!secretaryId) return []
	const rows = await db
		.selectDistinct({
			enpUserId: enpProfiles.userId,
			prefix: enpProfiles.prefix,
			firstName: enpProfiles.firstName,
			lastName: enpProfiles.lastName,
			suffix: enpProfiles.suffix,
		})
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(and(eq(secretarySubOrgMemberships.secretaryUserId, secretaryId), isNull(users.deletedAt)))
	return rows
}

/** `enp` when the user holds any ENP Secretary membership, `enterprise` when only enterprise ones, else null. */
export async function getSecretaryKind(
	secretaryUserId: string
): Promise<"enp" | "enterprise" | null> {
	const rows = await db
		.select({ kind: secretarySubOrgMemberships.kind })
		.from(secretarySubOrgMemberships)
		.where(eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId.trim()))
	if (rows.length === 0) return null
	return rows.some(row => row.kind === "enp") ? "enp" : "enterprise"
}
