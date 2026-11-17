import { eq } from "drizzle-orm"

import { dmConversations } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { loadPlatformRole } from "../../messages/lib/dm-pair-projection"
import { isDmStaffAudience } from "../../messages/lib/staff-projection"
import { canAccessConversation } from "../../messages/lib/team-thread"

/**
 * T-008 §6.1: same rule as HTTP (team threads: the customer or current team staff), plus which
 * audience room the socket belongs in (T-008 review M2). Both come from the DB role, never a
 * cached session role, so a demotion takes effect on the next check.
 */
export async function loadDmSocketAccess(
	userId: string,
	conversationId: string
): Promise<{ allowed: boolean; viewerIsStaff: boolean }> {
	const [row] = await db
		.select({
			kind: dmConversations.kind,
			lowUserId: dmConversations.lowUserId,
			highUserId: dmConversations.highUserId,
			customerUserId: dmConversations.customerUserId,
			mergedIntoConversationId: dmConversations.mergedIntoConversationId,
		})
		.from(dmConversations)
		.where(eq(dmConversations.id, conversationId))
		.limit(1)
	if (!row) return { allowed: false, viewerIsStaff: false }
	const platformRole = await loadPlatformRole(userId)
	return {
		allowed: canAccessConversation({ userId, platformRole }, row),
		// T-008 (Ken): in a team thread only team staff join the staff room; a firm sub_org_admin
		// or secretary customer joins the customer room like any client.
		viewerIsStaff: isDmStaffAudience(userId, platformRole, row),
	}
}

export async function verifyDmMembership(userId: string, conversationId: string): Promise<boolean> {
	return (await loadDmSocketAccess(userId, conversationId)).allowed
}
