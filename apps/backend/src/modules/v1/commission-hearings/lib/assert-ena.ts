import { ORPCError } from "@orpc/server"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

export function assertEnaRole(ctx: QlegalSessionContext): void {
	if (ctx.role !== "ena") {
		throw new ORPCError("FORBIDDEN", {
			message: "Electronic Notary Administrator access required",
		})
	}
}
