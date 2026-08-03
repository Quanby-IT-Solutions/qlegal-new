"use client"

import Link from "next/link"
import type { Route } from "next"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { useTokenBalanceQuery } from "../api/tokens.hooks"

/** Compact tokens preview for dashboard / appointments — full buy UI lives on Profile. */
export function ClientTokenBalanceBanner({ enabled = true }: { enabled?: boolean }) {
	const balanceQ = useTokenBalanceQuery(enabled)
	const tokens = balanceQ.data?.availableTokens ?? 0

	if (!enabled || balanceQ.isLoading) return null

	return (
		<section
			className={cn(
				"flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
				"bg-emerald-50/80 dark:bg-emerald-950/30"
			)}
		>
			<div>
				<p className="text-xs font-medium tracking-wide text-emerald-800 uppercase dark:text-emerald-300">
					Tokens
				</p>
				<p className="text-lg font-semibold tabular-nums">
					{tokens.toLocaleString("en-PH")}{" "}
					<span className="text-muted-foreground text-sm font-normal">available</span>
				</p>
				<p className="text-muted-foreground text-xs">
					Preview only — open Buy Tokens on Profile to purchase.
				</p>
			</div>
			<Link
				href={profilePath("client", { focus: "tokens" }) as Route}
				className={cn(buttonVariants({ size: "sm" }))}
			>
				Buy Tokens
			</Link>
		</section>
	)
}
