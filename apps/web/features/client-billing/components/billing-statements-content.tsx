"use client"

import Link from "next/link"

import { PageNoticeButton } from "@/core/components/enotarization-ph-notice"
import {
	useMyBillingAccountsQuery,
	useMyBillingStatementsQuery,
} from "@/features/client-billing/api/client-billing.hooks"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function BillingStatementsContent() {
	const statementsQ = useMyBillingStatementsQuery()
	const accountsQ = useMyBillingAccountsQuery()
	const items = statementsQ.data?.items ?? []
	const retainers = (accountsQ.data?.items ?? []).flatMap(account =>
		account.activeRetainer
			? [{ accountId: account.id, enpName: account.enpName, retainer: account.activeRetainer }]
			: []
	)

	return (
		<div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
			<div>
				<div className="flex w-full items-start justify-between gap-3">
					<div className="min-w-0">
						<h1 className="text-2xl font-semibold tracking-tight">Billing statements</h1>
					</div>
					<PageNoticeButton />
				</div>
				<p className="text-muted-foreground mt-1 text-sm">
					These list fees paid outside the platform. Nothing is collected on this page. Postpaid
					charges, when your account uses that plan, appear on the statement rather than as an
					amount due here.
				</p>
			</div>
			{retainers.length > 0 ? (
				<section className="space-y-2">
					<h2 className="text-sm font-medium">Retainer</h2>
					<ul className="space-y-2">
						{retainers.map(item => (
							<li key={item.accountId} className="rounded-md border px-3 py-3 text-sm">
								<p className="font-medium">{item.enpName}</p>
								<p>
									{formatPhp(item.retainer.monthlyAmountPhp)} / month · {item.retainer.coverage}
								</p>
							</li>
						))}
					</ul>
				</section>
			) : null}
			{statementsQ.isLoading ? (
				<p className="text-muted-foreground text-sm">Loading statements…</p>
			) : null}
			{statementsQ.isError ? (
				<p className="text-destructive text-sm">Could not load billing statements.</p>
			) : null}
			{!statementsQ.isLoading && items.length === 0 ? (
				<p className="text-muted-foreground text-sm">No billing statements yet.</p>
			) : null}
			<ul className="space-y-2">
				{items.map(statement => (
					<li key={statement.id}>
						<Link
							href={`/billing-statements/${statement.id}`}
							className="hover:bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-3 text-sm"
						>
							<span>
								<span className="font-medium">{statement.periodLabel}</span>
								<span className="text-muted-foreground block text-xs">{statement.enpName}</span>
							</span>
							<span className="tabular-nums">
								{formatPhp(statement.arrangementPhp)} outside ·{" "}
								{formatPhp(statement.platformDuePhp)} due
							</span>
						</Link>
					</li>
				))}
			</ul>
		</div>
	)
}
