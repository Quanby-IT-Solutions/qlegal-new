import { ORPCError } from "@orpc/server"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

function requireUserId(ctx: QlegalSessionContext | null): string {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx.userId
}

/**
 * Resolves which ENP billing acts for.
 * Secretaries have no enp_profiles row — they must pass the notary they are quoting for.
 */
export async function resolveEnpBillingActor(
	ctx: QlegalSessionContext | null,
	enpUserId?: string
): Promise<string> {
	const userId = requireUserId(ctx)

	if (ctx?.role === "secretary") {
		const target = enpUserId?.trim()
		if (!target) {
			throw new ORPCError("FORBIDDEN", {
				message: "Select the notary you are acting for to use billing arrangements.",
			})
		}
		if (!(await secretaryCanActForEnp(userId, target))) {
			throw new ORPCError("FORBIDDEN", { message: "You can't manage billing for this notary" })
		}
		return target
	}

	const target = enpUserId?.trim() || userId
	if (userId === target) return target
	if (!(await secretaryCanActForEnp(userId, target))) {
		throw new ORPCError("FORBIDDEN", { message: "You can't manage billing for this notary" })
	}
	return target
}
