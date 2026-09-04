import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from "@nestjs/common"
import { eq } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { publicAppUrl } from "@/config/env.config"
import { newFirmClientInviteToken } from "@/modules/v1/firm-client-invite/lib/invite-token"
import { firmSubOrgIdForEnpUser } from "@/modules/v1/sub-orgs/lib/firm-scope"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

function formatEnpDisplayName(row: {
	prefix: string | null
	firstName: string
	lastName: string
}): string {
	const name = [row.prefix?.trim(), row.firstName.trim(), row.lastName.trim()]
		.filter(Boolean)
		.join(" ")
	return name || "Electronic Notary Public"
}

@Injectable()
export class EnpClientInviteService {
	async ensureJoinLink(ctx: QlegalSessionContext | null | undefined) {
		if (!ctx?.userId) {
			throw new ForbiddenException("Authentication required")
		}
		if (ctx.role !== "enp") {
			throw new ForbiddenException("Only independent notaries can share a client upload QR")
		}

		const firmId = await firmSubOrgIdForEnpUser(ctx.userId)
		if (firmId) {
			throw new ForbiddenException(
				"Firm notaries use the law firm invite QR on Profile. This upload QR is for independent notaries."
			)
		}

		const [enp] = await db
			.select({
				clientJoinToken: enpProfiles.clientJoinToken,
				certificateStatus: enpProfiles.certificateStatus,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)

		if (!enp) {
			throw new ForbiddenException("ENP profile not found")
		}
		if (enp.certificateStatus !== "certified") {
			throw new BadRequestException(
				"Complete certification before sharing a client upload QR code"
			)
		}

		const enpDisplayName = formatEnpDisplayName(enp)
		if (enp.clientJoinToken) {
			return {
				inviteUrl: this.joinUrl(enp.clientJoinToken),
				enpDisplayName,
			}
		}

		const { token } = newFirmClientInviteToken()
		await db
			.update(enpProfiles)
			.set({ clientJoinToken: token, updatedAt: new Date() })
			.where(eq(enpProfiles.userId, ctx.userId))

		return {
			inviteUrl: this.joinUrl(token),
			enpDisplayName,
		}
	}

	async resolve(token: string) {
		const trimmed = token.trim()
		if (!trimmed) {
			throw new NotFoundException("Invite not found")
		}

		const [row] = await db
			.select({
				userId: enpProfiles.userId,
				certificateStatus: enpProfiles.certificateStatus,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				image: users.image,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(eq(enpProfiles.clientJoinToken, trimmed))
			.limit(1)

		if (!row) {
			throw new NotFoundException("Invite not found")
		}
		if (row.certificateStatus !== "certified") {
			throw new NotFoundException("This notary is not available for client uploads right now")
		}

		const firmId = await firmSubOrgIdForEnpUser(row.userId)
		if (firmId) {
			throw new NotFoundException(
				"This invite is for a firm notary. Ask them for their law firm invite link instead."
			)
		}

		return {
			token: trimmed,
			enpId: row.userId,
			enpDisplayName: formatEnpDisplayName(row),
			photoUrl: row.image?.trim() || null,
		}
	}

	private joinUrl(token: string): string {
		return `${publicAppUrl()}/join/enp/${token}`
	}
}
