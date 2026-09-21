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

/** DocOnChain `POST /generate/token` when the email is not a mintable DC user yet. */
export function isDoconchainGenerateTokenUserNotFoundError(message: string): boolean {
	return /user not found/i.test(message)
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
		/** Skip "already a member" short-circuit and re-run auto-join / sub-org add. */
		force?: boolean
	}
): Promise<void> {
	const email = args.email.trim().toLowerCase()
	if (!email) return

	if (args.force) {
		dc.invalidateOrganizationMemberCaches(args.email.trim())
	}

	const credentials = await resolveDoconchainApiCredentialsForEmail(email)
	const subOrgTarget = await loadSubOrgJoinTargetForEnp(args.enpUserId)

	const organizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()
	const role = env.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE?.trim() || "Member"

	const ensureParentOrgMembership = async (): Promise<void> => {
		if (!organizationId || !orgEmail) {
			log.debug(`DC skipping parent org join for ${email}: parent org not configured`)
			return
		}

		if (!args.force) {
			const membership = await dc.isEmailMemberOfConfiguredParentOrganization(email)
			if (membership === true) return
		}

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
			role,
			organizationId,
		})
	}

	// Sub-org mint requires a real DocOnChain user; parent auto-join creates it, then sub-org attach.
	if (credentials?.source === "sub-org" && subOrgTarget) {
		await ensureParentOrgMembership()
		log.log(`DC ensure sub-org membership before create for ${email}`)
		await dc.joinMemberToDoconchainSubOrganization({
			email: args.email.trim(),
			firstName: args.firstName.trim(),
			lastName: args.lastName.trim(),
			role,
			doconchainOrganizationId: subOrgTarget.doconchainOrganizationId,
			subOrganizationUuid: subOrgTarget.subOrganizationUuid,
			force: args.force,
		})
		return
	}

	await ensureParentOrgMembership()
}
