import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm"

import { auditEvents, enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type DoconchainApiCredentials = {
	clientKey: string
	clientSecret: string
}

export type DoconchainCredentialResolveResult = {
	creds: DoconchainApiCredentials | null
	/** QLegal firm sub_orgs.id that owns the resolved DocOnChain API keys (when known). */
	firmSubOrgId: string | null
	/** DocOnChain sub-org UUID currently stored on that firm row. */
	firmDoconchainSubOrgUuid: string | null
	/** Prior DocOnChain uuid from Admin member-move audit (ENP may still live there after a key recreate). */
	previousDoconchainSubOrgUuid: string | null
	/** Firm the ENP was Admin-moved into, when that row has no saved client_key/secret. */
	firmSubOrgIdMissingCreds: string | null
	firmNameMissingCreds: string | null
}

function pickCreds(
	rows: Array<{
		clientKey: string | null
		clientSecret: string | null
		updatedAt?: Date | null
	}>
): DoconchainApiCredentials | null {
	const withCreds = rows
		.filter(
			r =>
				typeof r.clientKey === "string" &&
				r.clientKey.trim() &&
				typeof r.clientSecret === "string" &&
				r.clientSecret.trim()
		)
		.toSorted((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0))

	const row = withCreds[0]
	if (!row?.clientKey || !row.clientSecret) return null
	return { clientKey: row.clientKey.trim(), clientSecret: row.clientSecret.trim() }
}

/**
 * Load DocOnChain `client_key` / `client_secret` saved on the given sub-org row(s).
 * Same role as parent `DOCONCHAIN_CLIENT_KEY` / `SECRET` in env — but per sub-org, from DB.
 */
export async function resolveDoconchainApiCredentialsForSubOrgs(
	subOrgIds: string[]
): Promise<DoconchainApiCredentials | null> {
	const ids = [...new Set(subOrgIds.map(id => id.trim()).filter(Boolean))]
	if (!ids.length) return null

	const rows = await db
		.select({
			clientKey: subOrgs.doconchainClientKey,
			clientSecret: subOrgs.doconchainClientSecret,
			updatedAt: subOrgs.updatedAt,
		})
		.from(subOrgs)
		.where(inArray(subOrgs.id, ids))

	return pickCreds(rows)
}

/** Latest Admin member invite/move/join firm for this ENP email (DocOnChain membership). */
async function findLatestFirmSubOrgFromMemberAudit(enpEmail: string): Promise<{
	id: string
	name: string | null
	/** DocOnChain uuid recorded on that Admin action (may differ from current firm row). */
	auditDoconchainSubOrgUuid: string | null
} | null> {
	const email = enpEmail.trim().toLowerCase()
	if (!email) return null

	const [hit] = await db
		.select({
			firmSubOrgId: auditEvents.targetId,
			firmName: subOrgs.name,
			payload: auditEvents.payload,
		})
		.from(auditEvents)
		.leftJoin(subOrgs, eq(subOrgs.id, auditEvents.targetId))
		.where(
			and(
				inArray(auditEvents.eventType, [
					"admin_doconchain_member_moved",
					"admin_doconchain_member_joined",
					"admin_doconchain_member_invited",
				]),
				eq(auditEvents.targetTable, "sub_orgs"),
				isNotNull(auditEvents.targetId),
				sql`lower(coalesce(${auditEvents.payload}->>'email', '')) = ${email}`
			)
		)
		.orderBy(desc(auditEvents.occurredAt))
		.limit(1)

	if (!hit) return null
	const id = hit.firmSubOrgId?.trim()
	if (!id) return null
	const payload =
		hit.payload && typeof hit.payload === "object" && !Array.isArray(hit.payload)
			? (hit.payload as Record<string, unknown>)
			: null
	const auditUuidRaw = payload?.doconchainSubOrgUuid ?? payload?.doconchain_sub_org_uuid
	const auditDoconchainSubOrgUuid =
		typeof auditUuidRaw === "string" && auditUuidRaw.trim() ? auditUuidRaw.trim() : null
	return { id, name: hit.firmName?.trim() || null, auditDoconchainSubOrgUuid }
}

/**
 * Prefer keys on the ENP workspace sub-org(s); if that row is personal / has no keys,
 * use the firm sub-org where Admin placed the ENP (audit), still from DB — not env.
 */
async function loadFirmDoconchainUuid(firmSubOrgId: string): Promise<string | null> {
	const [row] = await db
		.select({ uuid: subOrgs.doconchainSubOrgUuid })
		.from(subOrgs)
		.where(eq(subOrgs.id, firmSubOrgId))
		.limit(1)
	const uuid = row?.uuid?.trim()
	return uuid || null
}

export async function resolvePreferredDoconchainApiCredentialsDetailed(
	subOrgIds: string[],
	opts?: { enpEmail?: string }
): Promise<DoconchainCredentialResolveResult> {
	const empty: DoconchainCredentialResolveResult = {
		creds: null,
		firmSubOrgId: null,
		firmDoconchainSubOrgUuid: null,
		previousDoconchainSubOrgUuid: null,
		firmSubOrgIdMissingCreds: null,
		firmNameMissingCreds: null,
	}

	const email = opts?.enpEmail?.trim()
	const firm = email ? await findLatestFirmSubOrgFromMemberAudit(email) : null
	const firmUuid = firm ? await loadFirmDoconchainUuid(firm.id) : null
	const previousUuid =
		firm?.auditDoconchainSubOrgUuid && firm.auditDoconchainSubOrgUuid !== firmUuid
			? firm.auditDoconchainSubOrgUuid
			: null

	const fromWorkspace = await resolveDoconchainApiCredentialsForSubOrgs(subOrgIds)
	if (fromWorkspace) {
		return {
			...empty,
			creds: fromWorkspace,
			firmSubOrgId: firm?.id ?? null,
			firmDoconchainSubOrgUuid: firmUuid,
			previousDoconchainSubOrgUuid: previousUuid,
		}
	}

	if (!email || !firm) {
		return empty
	}

	const fromFirm = await resolveDoconchainApiCredentialsForSubOrgs([firm.id])
	if (fromFirm) {
		return {
			...empty,
			creds: fromFirm,
			firmSubOrgId: firm.id,
			firmDoconchainSubOrgUuid: firmUuid,
			previousDoconchainSubOrgUuid: previousUuid,
		}
	}

	return {
		...empty,
		firmSubOrgId: firm.id,
		firmDoconchainSubOrgUuid: firmUuid,
		previousDoconchainSubOrgUuid: previousUuid,
		firmSubOrgIdMissingCreds: firm.id,
		firmNameMissingCreds: firm.name,
	}
}

export async function resolvePreferredDoconchainApiCredentials(
	subOrgIds: string[],
	opts?: { enpEmail?: string }
): Promise<DoconchainApiCredentials | null> {
	const result = await resolvePreferredDoconchainApiCredentialsDetailed(subOrgIds, opts)
	return result.creds
}

/** Resolve DB DocOnChain API keys for an ENP (workspace, else firm from Admin membership). */
export async function resolvePreferredDoconchainApiCredentialsForEnpUser(
	enpUserId: string
): Promise<DoconchainApiCredentials | null> {
	const [row] = await db
		.select({
			subOrgId: enpProfiles.subOrgId,
			email: users.email,
		})
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)

	if (!row) return null
	const subOrgIds = row.subOrgId ? [row.subOrgId] : []
	return resolvePreferredDoconchainApiCredentials(subOrgIds, { enpEmail: row.email })
}

export function missingFirmDoconchainCredentialsMessage(firmName: string | null): string {
	const label = firmName?.trim() || "the firm sub-organization"
	return (
		`DocOnChain API credentials are missing for ${label}. ` +
		`Admin → Sub-organizations → open API credentials and paste that sub-org’s client_key and client_secret ` +
		`(returned when the DocOnChain sub-org was created). Parent Quanby keys cannot mint tokens for members of a sub-org.`
	)
}
