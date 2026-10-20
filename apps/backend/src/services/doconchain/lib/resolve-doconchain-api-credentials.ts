import { Logger } from "@nestjs/common"
import { desc, eq, or } from "drizzle-orm"

import { doconchainSubOrgCredentials, doconchainSubOrgInvites } from "@repo/db/schema"

import { decryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

const log = new Logger("DoconchainApiCredentials")

export type DoconchainApiCredentialSource = "parent" | "sub-org"

export type DoconchainApiCredentials = {
	source: DoconchainApiCredentialSource
	clientKey: string
	clientSecret: string
	subOrganizationUuid?: string
}

export function parentDoconchainApiCredentialsFromEnv(): DoconchainApiCredentials | null {
	const clientKey = env.DOCONCHAIN_CLIENT_KEY?.trim()
	const clientSecret = env.DOCONCHAIN_CLIENT_SECRET?.trim()
	if (!clientKey || !clientSecret) return null
	return { source: "parent", clientKey, clientSecret }
}

export function decryptStoredDoconchainClientSecret(
	stored: string,
	keyMaterial: string | undefined
): string | null {
	const value = stored.trim()
	if (!value) return null
	if (!isEnvelopeEncrypted(value)) return value
	try {
		return decryptEnvelopeString(value, keyMaterial)
	} catch (err) {
		log.warn(
			`Failed to decrypt DocOnChain sub-org client secret: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
		return null
	}
}

/**
 * Client key/secret that mints this ENP's DocOnChain JWT.
 *
 * A DocOnChain account belongs to exactly one organization, and only that organization's
 * client key can mint for it. The stored `enp_profiles.doconchain_org_scope` says which
 * one holds the account, so it decides first:
 * - `firm` → the firm's DocOnChain sub-org `client_key` / `client_secret` (firm logo in DOC Sign)
 * - `parent` → `DOCONCHAIN_CLIENT_KEY` / `DOCONCHAIN_CLIENT_SECRET` (parent branding)
 * - unknown → the **active workspace** picks (firm workspace → sub-org key, otherwise parent),
 *   and the first successful mint records the scope.
 *
 * Personal-only ENPs have no firm credentials and always resolve to the parent key.
 */
export async function resolveDoconchainApiCredentialsForEmail(
	email: string,
	options?: {
		forceParent?: boolean
		/**
		 * The firm sub-org key for this ENP's firm, ignoring scope and workspace. Null when the
		 * ENP has no firm with stored DocOnChain credentials. Used to try the other key after a 401.
		 */
		forceSubOrg?: boolean
		/**
		 * Pick by active workspace instead of the stored scope — for org join/move flows whose
		 * job is to make DocOnChain match the workspace.
		 */
		ignoreOrgScope?: boolean
		/** Prefer session active workspace; otherwise resolved from the user record. */
		activeContext?: "personal" | "firm" | null
	}
): Promise<DoconchainApiCredentials | null> {
	const parent = parentDoconchainApiCredentialsFromEnv()
	if (options?.forceParent) return parent

	const normalized = email.trim().toLowerCase()
	if (!normalized) return parent

	if (options?.forceSubOrg) {
		return loadFirmSubOrgCredentialsForEmail(normalized, "firm")
	}

	if (!options?.ignoreOrgScope) {
		const { loadEnpDoconchainOrgScopeByEmail } = await import("./doconchain-org-scope")
		const scope = await loadEnpDoconchainOrgScopeByEmail(normalized)
		if (scope === "parent") return parent
		if (scope === "firm") {
			return (await loadFirmSubOrgCredentialsForEmail(normalized, "firm")) ?? parent
		}
	}

	return (await loadFirmSubOrgCredentialsForEmail(normalized, options?.activeContext)) ?? parent
}

/**
 * Stored DocOnChain sub-org credentials for the ENP's firm, resolved through the workspace
 * rules (`activeContext: "firm"` forces the firm when the ENP has one). Null when the ENP has
 * no firm, or the firm has no DocOnChain credentials on file.
 */
async function loadFirmSubOrgCredentialsForEmail(
	normalized: string,
	activeContext: "personal" | "firm" | null | undefined
): Promise<DoconchainApiCredentials | null> {
	try {
		const { resolveDoconchainFirmQlegalSubOrgIdForEmail } =
			await import("./resolve-doconchain-workspace-scope")
		const firmQlegalSubOrgId = await resolveDoconchainFirmQlegalSubOrgIdForEmail(
			normalized,
			activeContext
		)
		if (!firmQlegalSubOrgId) return null

		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({
				clientKey: doconchainSubOrgCredentials.clientKey,
				clientSecretEncrypted: doconchainSubOrgCredentials.clientSecretEncrypted,
				subOrganizationUuid: doconchainSubOrgCredentials.subOrganizationUuid,
			})
			.from(doconchainSubOrgInvites)
			.innerJoin(
				doconchainSubOrgCredentials,
				or(
					eq(
						doconchainSubOrgCredentials.subOrganizationUuid,
						doconchainSubOrgInvites.subOrganizationUuid
					),
					eq(
						doconchainSubOrgCredentials.doconchainOrganizationId,
						doconchainSubOrgInvites.doconchainOrganizationId
					),
					eq(
						doconchainSubOrgCredentials.subOrganizationUuid,
						doconchainSubOrgInvites.doconchainOrganizationId
					),
					eq(
						doconchainSubOrgCredentials.doconchainOrganizationId,
						doconchainSubOrgInvites.subOrganizationUuid
					)
				)
			)
			.where(eq(doconchainSubOrgInvites.qlegalSubOrgId, firmQlegalSubOrgId))
			.orderBy(desc(doconchainSubOrgInvites.updatedAt))
			.limit(1)

		if (!row) return null
		const clientKey = row.clientKey?.trim()
		const clientSecret = decryptStoredDoconchainClientSecret(
			row.clientSecretEncrypted,
			env.DATA_ENCRYPTION_KEY
		)
		if (clientKey && clientSecret) {
			return {
				source: "sub-org",
				clientKey,
				clientSecret,
				subOrganizationUuid: row.subOrganizationUuid,
			}
		}
	} catch (err) {
		log.warn(
			`DocOnChain sub-org credential lookup failed for ${normalized}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}

	return null
}

export async function resolveDoconchainApiCredentialsForSubOrganization(
	subOrganizationUuid: string,
	doconchainOrganizationId?: string | null
): Promise<DoconchainApiCredentials | null> {
	const uuid = subOrganizationUuid.trim()
	const orgId = doconchainOrganizationId?.trim() ?? ""
	if (!uuid && !orgId) return null

	try {
		const { db } = await import("@/common/database/database.client")
		const where =
			uuid && orgId
				? or(
						eq(doconchainSubOrgCredentials.subOrganizationUuid, uuid),
						eq(doconchainSubOrgCredentials.doconchainOrganizationId, orgId)
					)
				: uuid
					? eq(doconchainSubOrgCredentials.subOrganizationUuid, uuid)
					: eq(doconchainSubOrgCredentials.doconchainOrganizationId, orgId)
		const [row] = await db
			.select({
				clientKey: doconchainSubOrgCredentials.clientKey,
				clientSecretEncrypted: doconchainSubOrgCredentials.clientSecretEncrypted,
				subOrganizationUuid: doconchainSubOrgCredentials.subOrganizationUuid,
			})
			.from(doconchainSubOrgCredentials)
			.where(where)
			.limit(1)

		const clientKey = row?.clientKey?.trim()
		if (!row) return null
		const clientSecret = row
			? decryptStoredDoconchainClientSecret(row.clientSecretEncrypted, env.DATA_ENCRYPTION_KEY)
			: null
		if (!clientKey || !clientSecret) return null
		return {
			source: "sub-org",
			clientKey,
			clientSecret,
			subOrganizationUuid: row.subOrganizationUuid,
		}
	} catch (err) {
		log.warn(
			`DocOnChain sub-org credential lookup failed for ${uuid || orgId}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
		return null
	}
}
