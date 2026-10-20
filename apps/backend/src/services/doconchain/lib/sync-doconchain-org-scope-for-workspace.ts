import { Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { ActiveWorkspace } from "@/common/session/qlegal-session.types"

import type { DoconchainAdapterService } from "../doconchain-adapter.service"
import {
	recordEnpDoconchainOrgScopeByUserId,
	type DoconchainOrgScope,
} from "./doconchain-org-scope"
import {
	ensureDoconchainEnpMembershipForProjectCreate,
	loadSubOrgJoinTargetForEnp,
} from "./ensure-doconchain-enp-project-access"
import { resolveDoconchainApiCredentialsForEmail } from "./resolve-doconchain-api-credentials"

const log = new Logger("DoconchainOrgScopeSync")

/**
 * Move the ENP's DocOnChain account to match the workspace they just switched to, once, so
 * Initiate Signing never has to: firm workspace → the firm's DocOnChain sub-org (firm branding),
 * personal → the parent org. Costs DocOnChain requests only when the account is on the wrong
 * side. Never throws — a failed move leaves the stored scope untouched and the token fallback
 * covers the next mint.
 */
export async function syncEnpDoconchainOrgScopeForWorkspace(
	dc: DoconchainAdapterService,
	args: { userId: string; context: ActiveWorkspace }
): Promise<DoconchainOrgScope | null> {
	if (!dc.isConfigured()) return null

	// Workspace switching must keep working even if this lookup fails (e.g. the
	// doconchain_org_scope migration has not run yet on this database).
	let enp:
		| { email: string; firstName: string | null; lastName: string | null; scope: string | null }
		| undefined
	try {
		;[enp] = await db
			.select({
				email: users.email,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				scope: enpProfiles.doconchainOrgScope,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)
	} catch (err) {
		log.warn(
			`DC org scope sync skipped userId=${args.userId}: ${
				err instanceof Error ? err.message.slice(0, 200) : String(err)
			}`
		)
		return null
	}
	if (!enp) return null
	const email = enp.email.trim().toLowerCase()
	if (!email) return null

	const firmTarget = await loadSubOrgJoinTargetForEnp(args.userId, "firm")
	const firmCredentials = firmTarget
		? await resolveDoconchainApiCredentialsForEmail(email, { forceSubOrg: true })
		: null
	const firmReachable = Boolean(firmTarget && firmCredentials?.source === "sub-org")

	// No firm DocOnChain org to move between: the parent org is the only place the account can be.
	if (!firmReachable) {
		await recordEnpDoconchainOrgScopeByUserId(args.userId, "parent")
		return "parent"
	}

	const target: DoconchainOrgScope = args.context === "firm" ? "firm" : "parent"
	if (enp.scope === target) return target

	log.log(
		`DC org scope sync userId=${args.userId} email=${email} ${enp.scope ?? "unknown"} → ${target} (workspace=${args.context})`
	)
	try {
		const synced = await ensureDoconchainEnpMembershipForProjectCreate(dc, {
			enpUserId: args.userId,
			email,
			firstName: enp.firstName?.trim() ?? "",
			lastName: enp.lastName?.trim() ?? "",
			force: true,
			activeContext: args.context,
		})
		if (synced && synced !== enp.scope) {
			// Tokens minted under the old org's key no longer match where the account lives.
			await dc.clearTokenCacheForEmail(email)
		}
		return synced
	} catch (err) {
		log.warn(
			`DC org scope sync failed userId=${args.userId} email=${email} target=${target}: ${
				err instanceof Error ? err.message.slice(0, 240) : String(err)
			}`
		)
		return null
	}
}
