import { and, eq } from "drizzle-orm"

import { clientTokenWallets, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { isPostpaidBillingModuleEnabled } from "@/modules/v1/platform-modules/lib/postpaid-billing-module"

export type PostpaidWalletStatus = {
	moduleEnabled: boolean
	isEnp: boolean
	suspended: boolean
	/** Module on, ENP, and not suspended: spends may go past the balance. */
	active: boolean
	unbilledTokens: number
	suspendedAt: Date | null
}

export function resolvePostpaidActive(input: {
	moduleEnabled: boolean
	isEnp: boolean
	suspendedAt: Date | null
}): boolean {
	return input.moduleEnabled && input.isEnp && !input.suspendedAt
}

export async function loadPostpaidWalletStatus(
	userId: string,
	workspaceSubOrgId: string
): Promise<PostpaidWalletStatus> {
	const [moduleEnabled, [enp], [wallet]] = await Promise.all([
		isPostpaidBillingModuleEnabled(),
		(async () =>
			db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, userId))
				.limit(1))(),
		(async () =>
			db
				.select({
					postpaidUnbilledTokens: clientTokenWallets.postpaidUnbilledTokens,
					postpaidSuspendedAt: clientTokenWallets.postpaidSuspendedAt,
				})
				.from(clientTokenWallets)
				.where(
					and(
						eq(clientTokenWallets.userId, userId),
						eq(clientTokenWallets.workspaceSubOrgId, workspaceSubOrgId)
					)
				)
				.limit(1))(),
	])
	const isEnp = Boolean(enp)
	const suspendedAt = wallet?.postpaidSuspendedAt ?? null
	return {
		moduleEnabled,
		isEnp,
		suspended: Boolean(suspendedAt),
		active: resolvePostpaidActive({ moduleEnabled, isEnp, suspendedAt }),
		unbilledTokens: wallet?.postpaidUnbilledTokens ?? 0,
		suspendedAt,
	}
}

export async function isPostpaidActive(userId: string, workspaceSubOrgId: string): Promise<boolean> {
	return (await loadPostpaidWalletStatus(userId, workspaceSubOrgId)).active
}
