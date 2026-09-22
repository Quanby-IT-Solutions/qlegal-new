import { ORPCError } from "@orpc/server"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import {
	firmSubOrgIdForClientUser,
	firmSubOrgIdForEnpUser,
} from "@/modules/v1/sub-orgs/lib/firm-scope"

export type ReviewAccessRow = {
	clientUserId: string
	enpUserId: string | null
	status: string
}

/**
 * ENP / secretary / open-pool access for viewing a client's KYC ID during document review.
 * Excludes the client principal (unlike general review get access).
 */
export async function assertEnpCanViewClientKycForReview(
	ctx: Pick<QlegalSessionContext, "userId" | "activeContext">,
	row: ReviewAccessRow & { workspaceSubOrgId?: string | null },
	userIsCertifiedEnp: (userId: string) => Promise<boolean>
): Promise<void> {
	if (row.enpUserId && ctx.userId === row.enpUserId) return
	if (row.enpUserId && (await secretaryCanActForEnp(ctx.userId, row.enpUserId))) return
	if (row.status === "open" && !row.enpUserId && (await userIsCertifiedEnp(ctx.userId))) {
		if (ctx.activeContext === "firm" && (await firmSubOrgIdForEnpUser(ctx.userId))) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
		}
		const firmId = await firmSubOrgIdForClientUser(row.clientUserId)
		if (firmId && row.workspaceSubOrgId === firmId) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
		}
		return
	}
	throw new ORPCError("FORBIDDEN", { message: "You cannot access this review request" })
}

export type ClientKycIdEmpty = {
	clientName: string
	governmentIdType: string | null
	front: null
	back: null
}

/** Empty KYC payload when artifacts are missing — PDF review must still work. */
export function emptyClientKycIdPayload(
	clientName: string,
	governmentIdType: string | null
): ClientKycIdEmpty {
	return {
		clientName,
		governmentIdType: governmentIdType?.trim() || null,
		front: null,
		back: null,
	}
}
