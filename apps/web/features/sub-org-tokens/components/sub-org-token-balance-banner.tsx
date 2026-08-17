"use client"

import type { Route } from "next"
import Link from "next/link"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useSubOrgTokenGrantQueueQuery,
	useSubOrgTokenPoolQuery,
} from "@/features/sub-org-tokens/api/sub-org-tokens.hooks"
import { TokenCoinMark } from "@/features/tokens/components/token-coin-mark"

/** Compact org inventory preview for sub-org admin overview — full grant UI lives on /admin/tokens. */
export function SubOrgTokenBalanceBanner({ enabled = true }: { enabled?: boolean }) {
	const profileQ = useAuthProfileMeQuery()
	const isSubOrgAdmin = profileQ.data?.role === "sub_org_admin"
	const poolQ = useSubOrgTokenPoolQuery(enabled && isSubOrgAdmin)
	const grantsQ = useSubOrgTokenGrantQueueQuery(enabled && isSubOrgAdmin)

	if (!enabled || !isSubOrgAdmin || poolQ.isLoading) return null
	if (poolQ.isError) return null

	const tokens = poolQ.data?.availableTokens ?? 0
	const pendingGrants = grantsQ.data?.items.length ?? 0
	const open = poolQ.data?.openAllocation ?? null

	return (
		<section className="bg-card flex flex-col gap-4 rounded-xl border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
			<div className="flex min-w-0 items-center gap-4 sm:gap-5">
				<TokenCoinMark size="md" />
				<div className="min-w-0">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Organization tokens
					</p>
					<p className="font-poppins text-foreground mt-1 text-3xl font-bold tracking-tight tabular-nums">
						{tokens.toLocaleString("en-PH")}
					</p>
					{pendingGrants > 0 ? (
						<p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
							{pendingGrants.toLocaleString("en-PH")} pending ENP request
							{pendingGrants === 1 ? "" : "s"}
						</p>
					) : open ? (
						<p className="text-muted-foreground mt-1 text-sm">
							{open.status === "quoted"
								? "Quote ready to pay"
								: "Waiting for superadmin to set a price"}
						</p>
					) : (
						<p className="text-muted-foreground mt-1 text-sm">
							Grant these to ENPs in {poolQ.data?.subOrgName ?? "your organization"}
						</p>
					)}
				</div>
			</div>
			<Link
				href={"/admin/tokens" as Route}
				className={cn(buttonVariants({ size: "sm" }), "shrink-0 self-start sm:self-center")}
			>
				{open?.status === "quoted" ? "Pay quote" : "Manage tokens"}
			</Link>
		</section>
	)
}
