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
 * One DocOnChain JWT per user, always minted with the parent organization
 * `DOCONCHAIN_CLIENT_KEY` / `DOCONCHAIN_CLIENT_SECRET`.
 *
 * Personal and enterprise workspaces still store uploads separately. Switching
 * workspace does not mint a second token from a sub-organization client key.
 */
export async function resolveDoconchainApiCredentialsForEmail(
	email: string,
	options?: {
		forceParent?: boolean
		/** Kept for callers. Workspace does not change which DocOnChain token is minted. */
		activeContext?: "personal" | "firm" | null
	}
): Promise<DoconchainApiCredentials | null> {
	void email
	void options
	return parentDoconchainApiCredentialsFromEnv()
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
