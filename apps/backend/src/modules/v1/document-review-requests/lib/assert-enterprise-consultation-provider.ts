import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export const CONSULTATION_REQUIRES_ENTERPRISE_MESSAGE =
	"Consultations are only available with enterprise lawyers. Choose another professional."

export const CONSULTATION_CLAIM_REQUIRES_ENTERPRISE_MESSAGE =
	"Only enterprise accounts can take consultation requests."

export async function isEnterpriseAccount(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ accountTier: users.accountTier })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	return row?.accountTier === "enterprise"
}

/** Only enterprise-tier lawyers/ENPs may be booked for, or take, consultations. */
export async function assertEnterpriseConsultationProvider(
	enpUserId: string,
	message = CONSULTATION_REQUIRES_ENTERPRISE_MESSAGE
): Promise<void> {
	if (!(await isEnterpriseAccount(enpUserId))) {
		throw new ORPCError("FORBIDDEN", { message })
	}
}
