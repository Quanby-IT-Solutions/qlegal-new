"use client"

import type { Route } from "next"
import Link from "next/link"

import type { UserProfile } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { profilePath } from "@/features/profile/lib/profile-routes"

import { useTokenBalanceQuery } from "../api/tokens.hooks"
import { formatPhpAmount, postpaidUsageHref } from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"
import { TOKEN_PURCHASE_COMING_SOON_MESSAGE } from "../lib/token-purchase-gate"
import { TokenCoinMark } from "./token-coin-mark"

/** Compact tokens preview for dashboard — full buy UI lives on Profile. */
export function ClientTokenBalanceBanner({
	enabled = true,
	role: roleProp,
}: {
	enabled?: boolean
	role?: UserProfile["role"] | null
}) {
	const profileQ = useAuthProfileMeQuery()
	const role = roleProp ?? profileQ.data?.role
	const canUseTokens = role === "enp"
	const tokenPurchaseDisabled = profileQ.data?.tokenPurchaseModuleEnabled !== true
	const grantFromSubOrg = profileQ.data?.tokenGrantFromSubOrg === true
	const balanceQ = useTokenBalanceQuery(enabled && canUseTokens)
	const tokens = balanceQ.data?.availableTokens ?? 0
	const tokenDebt = balanceQ.data?.tokenDebt ?? 0
	const fromCancellationTokens = balanceQ.data?.fromCancellationTokens ?? 0
	const postpaid = balanceQ.data?.postpaid
	const postpaidEnabled = postpaid?.enabled === true
	const postpaidSuspended = postpaidEnabled && postpaid?.suspended === true
	const showDebtWarning = tokenDebt > 0 && !postpaidEnabled

	if (!enabled || !canUseTokens || balanceQ.isLoading) return null

	return (
		<section
			className={cn(
				"flex flex-col gap-4 rounded-xl border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5",
				postpaidSuspended
					? "border-destructive/40 bg-destructive/5"
					: showDebtWarning
						? "border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30"
						: "bg-card"
			)}
		>
			<div className="flex min-w-0 items-center gap-4 sm:gap-5">
				<TokenCoinMark size="md" />
				<div className="min-w-0">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Available Qredits
					</p>
					<p className="font-poppins text-foreground mt-1 text-3xl font-bold tracking-tight tabular-nums">
						{tokens.toLocaleString("en-PH")}
					</p>
					{postpaidSuspended ? (
						<p className="text-destructive mt-1 text-xs">
							Postpaid billing is paused: a statement is overdue. Pay the Billeroo invoice to spend
							past your balance again.{" "}
							<Link href={postpaidUsageHref() as Route} className="font-medium underline">
								View statements
							</Link>
						</p>
					) : postpaidEnabled && postpaid ? (
						<p className="text-muted-foreground mt-1 text-xs">
							Postpaid · {formatQreditsLabel(postpaid.unbilledTokens)} unbilled this month (
							{formatPhpAmount(postpaid.unbilledPhp)}){" "}
							<Link href={postpaidUsageHref() as Route} className="font-medium underline">
								View usage
							</Link>
						</p>
					) : showDebtWarning ? (
						<p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
							Outstanding debt: {formatQreditsLabel(tokenDebt)} — clear before starting a session.
						</p>
					) : fromCancellationTokens > 0 ? (
						<p className="text-muted-foreground mt-1 text-sm">
							{fromCancellationTokens.toLocaleString("en-PH")} from cancelled bookings
						</p>
					) : null}
					{tokenPurchaseDisabled && !grantFromSubOrg ? (
						<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
							<span className="text-foreground font-medium">Coming soon.</span>{" "}
							{TOKEN_PURCHASE_COMING_SOON_MESSAGE}
						</p>
					) : null}
				</div>
			</div>
			{grantFromSubOrg ? (
				<Link
					href={profilePath(role, { focus: "tokens" }) as Route}
					className={cn(buttonVariants({ size: "sm" }), "shrink-0 self-start sm:self-center")}
				>
					Request Qredits
				</Link>
			) : tokenPurchaseDisabled ? (
				<span
					className={cn(
						buttonVariants({ size: "sm", variant: "secondary" }),
						"pointer-events-none shrink-0 self-start opacity-60 sm:self-center"
					)}
					aria-disabled="true"
				>
					Available soon
				</span>
			) : (
				<Link
					href={profilePath(role, { focus: "tokens" }) as Route}
					className={cn(buttonVariants({ size: "sm" }), "shrink-0 self-start sm:self-center")}
				>
					Purchase Qredits
				</Link>
			)}
		</section>
	)
}
