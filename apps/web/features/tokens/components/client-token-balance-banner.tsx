"use client"

import Link from "next/link"
import type { Route } from "next"

import type { UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { useTokenBalanceQuery } from "../api/tokens.hooks"

/** Compact tokens preview for dashboard / appointments — full buy UI lives on Profile. */
export function ClientTokenBalanceBanner({
	enabled = true,
	role: roleProp,
}: {
	enabled?: boolean
	role?: UserProfile["role"] | null
}) {
	const profileQ = useAuthProfileMeQuery()
	const role = roleProp ?? profileQ.data?.role
	const canUseTokens = role === "client" || role === "enp"
	const balanceQ = useTokenBalanceQuery(enabled && canUseTokens)
	const tokens = balanceQ.data?.availableTokens ?? 0
	const tokenDebt = balanceQ.data?.tokenDebt ?? 0

	if (!enabled || !canUseTokens || balanceQ.isLoading) return null

	return (
		<section
			className={cn(
				"flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
				tokenDebt > 0
					? "border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30"
					: "bg-emerald-50/80 dark:bg-emerald-950/30"
			)}
		>
			<div>
				<p
					className={cn(
						"text-xs font-medium tracking-wide uppercase",
						tokenDebt > 0
							? "text-amber-800 dark:text-amber-300"
							: "text-emerald-800 dark:text-emerald-300"
					)}
				>
					Tokens
				</p>
				<p className="text-lg font-semibold tabular-nums">
					{tokens.toLocaleString("en-PH")}{" "}
					<span className="text-muted-foreground text-sm font-normal">available</span>
				</p>
				{tokenDebt > 0 ? (
					<p className="text-amber-800 text-xs dark:text-amber-200">
						Outstanding debt: {tokenDebt.toLocaleString("en-PH")} token
						{tokenDebt === 1 ? "" : "s"} — clear before starting a session.
					</p>
				) : (
					<p className="text-muted-foreground text-xs">
						Preview only — manage tokens on Profile (₱30 = 1 token).
					</p>
				)}
			</div>
			<Link
				href={profilePath(role, { focus: "tokens" }) as Route}
				className={cn(buttonVariants({ size: "sm" }))}
			>
				Manage
			</Link>
		</section>
	)
}
