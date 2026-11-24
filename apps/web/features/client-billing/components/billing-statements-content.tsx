"use client"

import * as React from "react"
import Link from "next/link"

import { PageNoticeButton } from "@/core/components/enotarization-ph-notice"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	useMyBillingAccountsQuery,
	useMyBillingStatementsQuery,
} from "@/features/client-billing/api/client-billing.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function BillingStatementsContent() {
	const statementsQ = useMyBillingStatementsQuery()
	const accountsQ = useMyBillingAccountsQuery()
	const items = statementsQ.data?.items ?? []
	const [view, setView] = React.useState<"list" | "cards">("list")
	const [page, setPage] = React.useState(1)
	const currentPage = clampPage(page, items.length, 10)
	const rows = items.slice((currentPage - 1) * 10, currentPage * 10)
	const retainers = (accountsQ.data?.items ?? []).flatMap(account =>
		account.activeRetainer
			? [{ accountId: account.id, enpName: account.enpName, retainer: account.activeRetainer }]
			: []
	)

	return (
		<div className="mx-auto w-full space-y-6">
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
			{!statementsQ.isLoading && !statementsQ.isError && items.length === 0 && (
				<div
					role="status"
					className="bg-muted/20 rounded-2xl border border-dashed px-6 py-10 text-center"
				>
					<h2 className="text-base font-semibold">No billing statements yet</h2>
					<p className="text-muted-foreground mt-2 text-sm">
						Your billing statements will appear here when they are available.
					</p>
				</div>
			)}
			{!statementsQ.isLoading && !statementsQ.isError && items.length > 0 && (
				<>
					<div className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-muted-foreground text-sm">{items.length} statements</p>
						<div
							role="group"
							aria-label="Statement view"
							className="bg-card inline-flex gap-1 rounded-xl border p-1"
						>
							{(["list", "cards"] as const).map(option => (
								<Button
									key={option}
									variant="ghost"
									size="sm"
									aria-pressed={view === option}
									className={cn("h-8", view === option && "bg-primary/10 text-primary")}
									onClick={() => setView(option)}
								>
									{option === "list" ? "List View" : "Card View"}
								</Button>
							))}
						</div>
					</div>
					{view === "list" && (
						<div className="bg-card hidden overflow-x-auto rounded-2xl border lg:block">
							<table className="w-full text-sm">
								<thead className="text-muted-foreground border-b">
									<tr>
										{[
											"Statement period",
											"ENP / Lawyer",
											"Paid outside platform",
											"Platform due",
											"Actions",
										].map(label => (
											<th
												key={label}
												scope="col"
												className="px-4 py-3 text-left font-medium last:text-right"
											>
												{label}
											</th>
										))}
									</tr>
								</thead>
								<tbody>
									{rows.map(statement => (
										<tr key={statement.id} className="hover:bg-muted/30 border-b last:border-0">
											<td className="px-4 py-4 font-semibold">
												<Link
													href={`/billing-statements/${statement.id}`}
													className="hover:underline"
												>
													{statement.periodLabel}
												</Link>
											</td>
											<td className="px-4 py-4">{statement.enpName}</td>
											<td className="px-4 py-4 tabular-nums">
												{formatPhp(statement.arrangementPhp)}
											</td>
											<td className="px-4 py-4 tabular-nums">
												{formatPhp(statement.platformDuePhp)}
											</td>
											<td className="px-4 py-4 text-right">
												<Link
													href={`/billing-statements/${statement.id}`}
													className={buttonVariants({ variant: "outline", size: "sm" })}
												>
													View statement
												</Link>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
					<ul
						className={cn(
							"grid gap-3 md:grid-cols-2 xl:grid-cols-3",
							view === "list" && "lg:hidden"
						)}
					>
						{rows.map(statement => (
							<li key={statement.id} className="bg-card flex flex-col gap-4 rounded-2xl border p-4">
								<div>
									<h2 className="font-semibold break-words">{statement.periodLabel}</h2>
									<p className="text-muted-foreground mt-1 text-sm">{statement.enpName}</p>
								</div>
								<dl className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
									<div>
										<dt className="text-muted-foreground text-xs">Paid outside platform</dt>
										<dd className="mt-1 font-medium tabular-nums">
											{formatPhp(statement.arrangementPhp)}
										</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs">Platform due</dt>
										<dd className="mt-1 font-medium tabular-nums">
											{formatPhp(statement.platformDuePhp)}
										</dd>
									</div>
								</dl>
								<Link
									href={`/billing-statements/${statement.id}`}
									className={cn(
										buttonVariants({ variant: "outline", size: "sm" }),
										"mt-auto self-end"
									)}
								>
									View statement
								</Link>
							</li>
						))}
					</ul>
					<DocumentReviewPagination
						page={currentPage}
						pageSize={10}
						total={items.length}
						onPageChange={setPage}
						ariaLabel="Billing statement pages"
					/>
				</>
			)}{" "}
		</div>
	)
}
