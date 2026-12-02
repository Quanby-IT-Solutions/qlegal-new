import { and, eq, isNull } from "drizzle-orm"

import { clientProfiles, enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

function enpDisplayName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	return [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean).join(" ").trim()
}

/**
 * Resolves folder labels for the organized storage key.
 * Prefer an ENP on the sub-org (especially `preferredUserId`); fall back to client / org name.
 */
export async function resolveDocumentStorageLabels(args: {
	subOrgId: string
	/** Prefer this user's ENP/client name when multiple people share the sub-org. */
	preferredUserId?: string
	/**
	 * Read on this executor instead of the global pool. Callers that hold a signing transaction
	 * pass it so the lookup does not take a second connection (QUA-633).
	 */
	executor?: Pick<typeof db, "select">
}): Promise<{ orgName: string; personName: string }> {
	const x = args.executor ?? db
	const [org] = await x
		.select({ name: subOrgs.name, ownerId: subOrgs.ownerId })
		.from(subOrgs)
		.where(eq(subOrgs.id, args.subOrgId))
		.limit(1)

	const orgName = org?.name?.trim() || "Workspace"

	const enps = await x
		.select({
			userId: enpProfiles.userId,
			prefix: enpProfiles.prefix,
			firstName: enpProfiles.firstName,
			lastName: enpProfiles.lastName,
			suffix: enpProfiles.suffix,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.subOrgId, args.subOrgId))

	if (enps.length > 0) {
		const preferred =
			(args.preferredUserId ? enps.find(e => e.userId === args.preferredUserId) : undefined) ??
			(enps.length === 1 ? enps[0] : undefined)
		if (preferred) {
			return { orgName, personName: enpDisplayName(preferred) || "ENP" }
		}
		return { orgName, personName: "Shared ENPs" }
	}

	const clients = await x
		.select({
			userId: clientProfiles.userId,
			firstName: clientProfiles.firstName,
			lastName: clientProfiles.lastName,
		})
		.from(clientProfiles)
		.where(eq(clientProfiles.subOrgId, args.subOrgId))

	if (clients.length > 0) {
		const preferred =
			(args.preferredUserId ? clients.find(c => c.userId === args.preferredUserId) : undefined) ??
			(clients.length === 1 ? clients[0] : undefined)
		if (preferred) {
			const name = `${preferred.firstName} ${preferred.lastName}`.trim()
			return { orgName, personName: name || "Client" }
		}
		return { orgName, personName: "Shared Clients" }
	}

	if (org?.ownerId) {
		const [owner] = await x
			.select({ name: users.name })
			.from(users)
			.where(and(eq(users.id, org.ownerId), isNull(users.deletedAt)))
			.limit(1)
		if (owner?.name?.trim()) {
			return { orgName, personName: owner.name.trim() }
		}
	}

	return { orgName, personName: "Unknown" }
}
