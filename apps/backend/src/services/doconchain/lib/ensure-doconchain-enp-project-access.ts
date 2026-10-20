import { Logger } from "@nestjs/common"
import { desc, eq } from "drizzle-orm"

import { doconchainSubOrgInvites } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { ActiveWorkspace } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback, env } from "@/config/env.config"

import type { DoconchainAdapterService } from "../doconchain-adapter.service"
import {
	recordEnpDoconchainOrgScopeByUserId,
	type DoconchainOrgScope,
} from "./doconchain-org-scope"
import { isDoconchainExistingOrganizationEmailError } from "./is-doconchain-existing-org-email-error"
import { resolveDoconchainApiCredentialsForEmail } from "./resolve-doconchain-api-credentials"
import { resolveDoconchainFirmQlegalSubOrgId } from "./resolve-doconchain-workspace-scope"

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

/**
 * `POST /generate/token` returned 401 for this email. The API client on this server
 * (staging `stg-api2` or prelive `sb-api2`) cannot mint a JWT — the notary was usually
 * onboarded under the other DocOnChain tenant, or under a firm sub-org client key from it.
 */
export function isDoconchainGenerateTokenUnauthorizedError(message: string): boolean {
	return (
		/could not obtain doconchain token/i.test(message) && isDoconchainUnauthorizedError(message)
	)
}

/** Join/move the notary onto this server's DocOnChain org, then mint again. */
export function shouldRejoinEnpAfterDoconchainTokenFailure(message: string): boolean {
	return (
		isDoconchainGenerateTokenUserNotFoundError(message) ||
		isDoconchainGenerateTokenUnauthorizedError(message)
	)
}

export type SubOrgJoinTarget = {
	doconchainOrganizationId: string
	subOrganizationUuid: string
}

/**
 * Firm DocOnChain sub-org join target for the ENP's **active firm workspace**.
 * Personal workspace returns null so projects mint under parent branding (no firm logo).
 */
export async function loadSubOrgJoinTargetForEnp(
	enpUserId: string,
	activeContext?: ActiveWorkspace | null
): Promise<SubOrgJoinTarget | null> {
	const firmQlegalSubOrgId = await resolveDoconchainFirmQlegalSubOrgId({
		enpUserId,
		activeContext,
	})
	if (!firmQlegalSubOrgId) return null

	const [row] = await db
		.select({
			doconchainOrganizationId: doconchainSubOrgInvites.doconchainOrganizationId,
			subOrganizationUuid: doconchainSubOrgInvites.subOrganizationUuid,
		})
		.from(doconchainSubOrgInvites)
		.where(eq(doconchainSubOrgInvites.qlegalSubOrgId, firmQlegalSubOrgId))
		.orderBy(desc(doconchainSubOrgInvites.updatedAt))
		.limit(1)

	const doconchainOrganizationId = row?.doconchainOrganizationId?.trim()
	const subOrganizationUuid = row?.subOrganizationUuid?.trim()
	if (!doconchainOrganizationId || !subOrganizationUuid) return null
	return { doconchainOrganizationId, subOrganizationUuid }
}

/**
 * Make the ENP's DocOnChain membership match the workspace: firm workspace → the firm's
 * DocOnChain sub-org, personal → the parent org. Returns the scope DocOnChain now holds the
 * account in, or null when the join could not run (so nothing is recorded).
 */
export async function ensureDoconchainEnpMembershipForProjectCreate(
	dc: DoconchainAdapterService,
	args: {
		enpUserId: string
		email: string
		firstName: string
		lastName: string
		/** Skip "already a member" short-circuit and re-run auto-join / sub-org add. */
		force?: boolean
		/** Prefer session active workspace for firm vs personal DocOnChain branding. */
		activeContext?: ActiveWorkspace | null
	}
): Promise<DoconchainOrgScope | null> {
	const email = args.email.trim().toLowerCase()
	if (!email) return null

	if (args.force) {
		dc.invalidateOrganizationMemberCaches(args.email.trim())
	}

	// The workspace is the intent here; the stored scope is what this join will update.
	const credentials = await resolveDoconchainApiCredentialsForEmail(email, {
		activeContext: args.activeContext,
		ignoreOrgScope: true,
	})
	const subOrgTarget = await loadSubOrgJoinTargetForEnp(args.enpUserId, args.activeContext)

	const organizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
	const orgEmail = doconchainOrgEmailFallback()?.trim()
	const role = env.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE?.trim() || "Member"

	// True when the parent join could not prove where DocOnChain holds the account.
	let parentMembershipUnsettled = false

	const ensureParentOrgMembership = async (): Promise<string | null> => {
		if (!organizationId || !orgEmail) {
			log.debug(`DC skipping parent org join for ${email}: parent org not configured`)
			return null
		}

		if (!args.force) {
			const membership = await dc.isEmailMemberOfConfiguredParentOrganization(email)
			if (membership === true) return null
		}

		log.log(`DC ensure parent org membership before create for ${email}`)
		try {
			const joined = await dc.autoJoinMemberToOrganization({
				email: args.email.trim(),
				firstName: args.firstName.trim(),
				lastName: args.lastName.trim(),
				role,
				organizationId,
			})
			return joined.memberId?.trim() || null
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			if (/could not obtain doconchain token/i.test(message)) {
				log.warn(
					`DC parent org token unavailable; continuing create for ${email}: ${message.slice(0, 180)}`
				)
				parentMembershipUnsettled = true
				return null
			}
			if (!isDoconchainExistingOrganizationEmailError(err)) {
				throw err
			}
			if (await dc.canMintParentTokenForEmail(email).catch(() => false)) {
				log.log(`DC ${email} already mints with parent credentials; skipping parent move`)
				return null
			}
			// Email already lives in a firm/sibling org — move onto parent so parent
			// credentials can mint a JWT (required for personal-workspace branding).
			log.warn(
				`DC parent auto-join conflict for ${email}; moving onto parent org ${organizationId}: ${message.slice(0, 180)}`
			)
			const moved = await dc.moveExistingOrganizationMemberToOrganization({
				email: args.email.trim(),
				organizationId,
				role,
			})
			if (moved) {
				log.log(`DC moved ${email} onto parent org ${organizationId}`)
				return null
			}
			// DC says "your or another organization": the email may already be on the parent
			// even when the roster/search misses it. Let token mint + project create decide.
			log.warn(
				`DC could not resolve a movable member for ${email} on parent org ${organizationId}; continuing to token mint`
			)
			parentMembershipUnsettled = true
			return null
		}
	}

	// Firm workspace: sub-org mint + firm branding. Personal: parent join only (no firm logo).
	if (credentials?.source === "sub-org" && subOrgTarget) {
		const knownMemberId = await ensureParentOrgMembership()
		log.log(`DC ensure sub-org membership before create for ${email}`)
		try {
			await dc.joinMemberToDoconchainSubOrganization({
				email: args.email.trim(),
				firstName: args.firstName.trim(),
				lastName: args.lastName.trim(),
				role,
				doconchainOrganizationId: subOrgTarget.doconchainOrganizationId,
				subOrganizationUuid: subOrgTarget.subOrganizationUuid,
				force: args.force,
				knownMemberId: knownMemberId ?? undefined,
			})
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			if (/could not obtain doconchain token/i.test(message)) {
				log.warn(
					`DC org token unavailable for sub-org join; continuing create for ${email}: ${message.slice(0, 180)}`
				)
				return null
			}
			throw err
		}
		await recordEnpDoconchainOrgScopeByUserId(args.enpUserId, "firm")
		return "firm"
	}

	await ensureParentOrgMembership()
	if (!organizationId || !orgEmail || parentMembershipUnsettled) return null
	await recordEnpDoconchainOrgScopeByUserId(args.enpUserId, "parent")
	return "parent"
}
