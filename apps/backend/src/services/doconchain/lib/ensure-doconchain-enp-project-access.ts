import { Logger } from "@nestjs/common"
import { desc, eq } from "drizzle-orm"

import { doconchainSubOrgInvites, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import type { DoconchainAdapterService } from "../doconchain-adapter.service"
import { resolveDoconchainApiCredentialsForEmail } from "./resolve-doconchain-api-credentials"

const log = new Logger("DoconchainEnpProjectAccess")

export function isDoconchainUnauthorizedError(message: string): boolean {
	return (
		message.includes("401") ||
		/E_UNAUTHORIZED_ACCESS/i.test(message) ||
		message.toLowerCase().includes("unauthorized")
	)
}

export type SubOrgJoinTarget = {
	doconchainOrganizationId: string
	subOrganizationUuid: string
}

export async function loadSubOrgJoinTargetForEnp(
	enpUserId: string
): Promise<SubOrgJoinTarget | null> {
	const [row] = await db
		.select({
			doconchainOrganizationId: doconchainSubOrgInvites.doconchainOrganizationId,
			subOrganizationUuid: doconchainSubOrgInvites.subOrganizationUuid,
		})
		.from(enpProfiles)
		.innerJoin(
			doconchainSubOrgInvites,
			eq(doconchainSubOrgInvites.qlegalSubOrgId, enpProfiles.subOrgId)
		)
		.where(eq(enpProfiles.userId, enpUserId))
		.orderBy(desc(doconchainSubOrgInvites.updatedAt))
		.limit(1)

	const doconchainOrganizationId = row?.doconchainOrganizationId?.trim()
	const subOrganizationUuid = row?.subOrganizationUuid?.trim()
	if (!doconchainOrganizationId || !subOrganizationUuid) return null
	return { doconchainOrganizationId, subOrganizationUuid }
}

export async function ensureDoconchainEnpMembershipForProjectCreate(
	dc: DoconchainAdapterService,
	args: {
		enpUserId: string
		email: string
		firstName: string
		lastName: string
	}
): Promise<void> {
	const email = args.email.trim().toLowerCase()
	if (!email) return

	const credentials = await resolveDoconchainApiCredentialsForEmail(email)
	const subOrgTarget = await loadSubOrgJoinTargetForEnp(args.enpUserId)

	if (credentials?.source === "sub-org" && subOrgTarget) {
		log.log(`DC ensure sub-org membership before create for ${email}`)
		await dc.joinMemberToDoconchainSubOrganization({
			email: args.email.trim(),
			firstName: args.firstName.trim(),
			lastName: args.lastName.trim(),
			role: env.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE?.trim() || "Member",
			doconchainOrganizationId: subOrgTarget.doconchainOrganizationId,
			subOrganizationUuid: subOrgTarget.subOrganizationUuid,
		})
		return
	}

	const organizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()
	if (!organizationId || !orgEmail) {
		log.debug(`DC skipping parent org join for ${email}: parent org not configured`)
		return
	}

	const membership = await dc.isEmailMemberOfConfiguredParentOrganization(email)
	if (membership === true) return

	log.log(`DC ensure parent org membership before create for ${email}`)
	const token = await dc.getAccessToken(orgEmail, {
		allowMock: false,
		forceParentCredentials: true,
	})
	await dc.autoJoinMemberInOrganization({
		token,
		email: args.email.trim(),
		firstName: args.firstName.trim(),
		lastName: args.lastName.trim(),
		role: env.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE?.trim() || "Member",
		organizationId,
	})
}
