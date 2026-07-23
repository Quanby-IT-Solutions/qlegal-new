import { eq } from "drizzle-orm"

import { subOrgs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import type { DoconchainAdapterService } from "./doconchain-adapter.service"
import type { DoconchainApiCredentials } from "./resolve-doconchain-api-credentials"

function resolveParentOrganizationUuid(): string | null {
	const uuid = env.DOCONCHAIN_ORGANIZATION_UUID?.trim()
	if (uuid) return uuid
	const id = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
	if (
		id &&
		/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
	) {
		return id
	}
	return null
}

/**
 * When a firm row is missing DocOnChain client_key/secret, create a fresh DocOnChain
 * sub-org under the parent and persist the returned credentials (keys are only shown once).
 */
export async function ensureFirmDoconchainApiCredentials(args: {
	dc: DoconchainAdapterService
	firmSubOrgId: string
	/** Re-attach this ENP email to the (possibly new) DocOnChain sub-org after recreate. */
	enpEmail?: string
	enpFirstName?: string
	enpLastName?: string
	log?: { warn: (msg: string) => void; debug?: (msg: string) => void }
}): Promise<DoconchainApiCredentials> {
	const [org] = await db.select().from(subOrgs).where(eq(subOrgs.id, args.firmSubOrgId)).limit(1)
	if (!org || org.deletedAt) {
		throw new Error("Firm sub-organization not found")
	}

	const existingKey = org.doconchainClientKey?.trim()
	const existingSecret = org.doconchainClientSecret?.trim()
	if (existingKey && existingSecret) {
		return { clientKey: existingKey, clientSecret: existingSecret }
	}

	const existingUuid = org.doconchainSubOrgUuid?.trim()
	if (existingUuid) {
		// Recreating a DocOnChain sub-org orphans ENPs still on the old UUID (User not found on mint).
		throw new Error(
			`Firm "${org.name}" already has DocOnChain uuid …${existingUuid.slice(-12)} but client_key/secret are missing. ` +
				`Paste the original client_key and client_secret in Admin → Sub-organizations → API credentials (do not recreate).`
		)
	}

	const parentOrgUuid = resolveParentOrganizationUuid()
	if (!parentOrgUuid) {
		throw new Error(
			"Set DOCONCHAIN_ORGANIZATION_UUID to recreate DocOnChain API credentials for this firm."
		)
	}

	const address =
		env.DOCONCHAIN_SUBORG_DEFAULT_ADDRESS?.trim() ||
		"Makati City, Metro Manila, Philippines"

	args.log?.warn(
		`Firm "${org.name}" is missing DocOnChain client_key/secret — creating a DocOnChain sub-org to obtain API credentials`
	)

	const created = await args.dc.createSubOrganization({
		name: `${org.name.trim() || "Firm"} API`,
		address,
		subOrganizationTypeName: "Company",
		organizationUuid: parentOrgUuid,
	})

	const clientKey = created.clientKey?.trim() || null
	const clientSecret = created.clientSecret?.trim() || null
	if (!clientKey || !clientSecret) {
		throw new Error(
			`DocOnChain created sub-org ${created.id} but did not return client_key/client_secret`
		)
	}

	const previousUuid = org.doconchainSubOrgUuid?.trim() || null
	const now = new Date()
	await db
		.update(subOrgs)
		.set({
			doconchainSubOrgUuid: created.id,
			doconchainClientKey: clientKey,
			doconchainClientSecret: clientSecret,
			updatedAt: now,
		})
		.where(eq(subOrgs.id, args.firmSubOrgId))

	args.log?.warn(
		`Saved DocOnChain API credentials for firm "${org.name}" (dcUuid …${created.id.slice(-12)}${
			previousUuid && previousUuid !== created.id
				? `; previous uuid …${previousUuid.slice(-12)} replaced — re-transfer credits if needed`
				: ""
		})`
	)

	const enpEmail = args.enpEmail?.trim()
	if (enpEmail) {
		try {
			const organizationId = await args.dc.resolveOrganizationNumericIdByUuid(created.id)
			if (organizationId) {
				await args.dc.inviteOrMoveMemberToOrganization({
					email: enpEmail,
					firstName: args.enpFirstName?.trim() || "ENP",
					lastName: args.enpLastName?.trim() || "Member",
					role: "Member",
					organizationId,
				})
				args.log?.debug?.(
					`Re-attached ${enpEmail} to DocOnChain sub-org …${created.id.slice(-12)}`
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			args.log?.warn(
				`Saved firm DocOnChain credentials but could not re-attach ${enpEmail}: ${msg.slice(0, 200)}`
			)
		}
	}

	return { clientKey, clientSecret }
}
