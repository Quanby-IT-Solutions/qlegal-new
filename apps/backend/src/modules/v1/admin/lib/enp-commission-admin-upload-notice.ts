import type { Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { commissionNotarizationGaps, type AdminEnpCommissionCertificate } from "@repo/contracts"
import { enpProfiles, users } from "@repo/db/schema"

import type { EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"

/**
 * The one email for a superadmin upload on behalf (T-007 scope addition). Sent after the approval
 * has committed, so a failed send can never undo it; a failure is logged (no address, no file) and
 * the dashboard and certificate card still tell the user.
 */
export async function deliverEnpCommissionAdminUploadNotice(args: {
	email: EmailAdapter | undefined
	log: Pick<Logger, "warn">
	userId: string
	approvedAt: Date
	certificate: Pick<
		AdminEnpCommissionCertificate,
		"rollNo" | "npnCommissionNo" | "commissionValidUntil" | "scCommissionStatus"
	>
}): Promise<"sent" | "skipped" | "failed"> {
	if (!args.email) return "skipped"
	try {
		const [account] = await db
			.select({ email: users.email, name: users.name, firstName: enpProfiles.firstName })
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(eq(users.id, args.userId))
			.limit(1)
		if (!account?.email) return "skipped"
		const gaps = commissionNotarizationGaps(args.certificate, args.approvedAt)
		const missing = [
			...gaps.missing,
			...(gaps.validityExpired ? ["a current validity date"] : []),
			...(gaps.scStatusBlocked ? ["an active Supreme Court status"] : []),
		]
		await args.email.sendTransactional(
			account.email,
			"enp_commission_certificate_uploaded_for_you",
			{
				name: account.firstName?.trim() || account.name || "",
				approvedAtIso: args.approvedAt.toISOString(),
				missing: missing.join(", "),
			}
		)
		return "sent"
	} catch (error) {
		const name = error instanceof Error ? error.name : "unknown"
		args.log.warn(
			`enp_commission_certificate_uploaded_for_you send failed user=${args.userId} (${name})`
		)
		return "failed"
	}
}
