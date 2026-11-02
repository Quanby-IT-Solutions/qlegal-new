"use client"

import Link from "next/link"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { useBillingStatementQuery } from "@/features/client-billing/api/client-billing.hooks"
import {
	billingStatementCsv,
	buildBillingStatementPdf,
} from "@/features/client-billing/lib/export-statement"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function BillingStatementDetailContent({ statementId }: { statementId: string }) {
	const statementQ = useBillingStatementQuery(statementId)
	const detail = statementQ.data

	if (statementQ.isLoading)
		return <p className="text-muted-foreground text-sm">Loading statement…</p>
	if (!detail) return <p className="text-destructive text-sm">Billing statement not found.</p>

	const accountLabel =
		detail.account.companyName?.trim() || detail.account.clientName?.trim() || "Billing company"
	const exportInput = {
		periodLabel: detail.statement.periodLabel,
		clientName: accountLabel,
		enpName: detail.account.enpName,
		charges: detail.charges.map(charge => ({
			description: charge.usedByClientName
				? `${charge.description} (${charge.usedByClientName})`
				: charge.description,
			amountPhp: charge.amountPhp,
		})),
		arrangementPhp: detail.statement.arrangementPhp,
	}

	async function downloadPdf() {
		try {
			const bytes = await buildBillingStatementPdf(exportInput)
			const blob = new Blob([Uint8Array.from(bytes)], { type: "application/pdf" })
			const url = URL.createObjectURL(blob)
			const link = document.createElement("a")
			link.href = url
			link.download = `billing-statement-${statementId}.pdf`
			link.click()
			URL.revokeObjectURL(url)
		} catch {
			toast.error("Could not download the billing statement")
		}
	}

	function downloadCsv() {
		const blob = new Blob([billingStatementCsv(exportInput)], { type: "text/csv" })
		const url = URL.createObjectURL(blob)
		const link = document.createElement("a")
		link.href = url
		link.download = `billing-statement-${statementId}.csv`
		link.click()
		URL.revokeObjectURL(url)
	}

	return (
		<div className="space-y-6">
			<div>
				<Link href="/billing-statements" className="text-muted-foreground text-sm hover:underline">
					Billing statements
				</Link>
				<h1 className="mt-2 text-2xl font-semibold tracking-tight">
					{detail.statement.periodLabel}
				</h1>
				<p className="text-muted-foreground text-sm">
					{detail.account.enpName} · {accountLabel}
				</p>
			</div>

			<div className="rounded-md border px-3 py-3 text-sm">
				<p className="font-medium">Nothing due on {brand.shortName}</p>
				<p className="mt-1 text-lg font-semibold tabular-nums">
					{formatPhp(detail.statement.platformDuePhp)}
				</p>
				<p className="text-muted-foreground mt-1">
					Arrangement paid outside: {formatPhp(detail.statement.arrangementPhp)}
				</p>
			</div>

			<ul className="space-y-2">
				{detail.charges.map(charge => (
					<li
						key={charge.id}
						className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2 text-sm"
					>
						<span>
							{charge.description}
							{charge.usedByClientName ? (
								<span className="text-muted-foreground block text-xs">
									Client: {charge.usedByClientName}
								</span>
							) : null}
						</span>
						<span className="tabular-nums">{formatPhp(charge.amountPhp)}</span>
					</li>
				))}
			</ul>

			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={downloadCsv}
					aria-label="Download billing statement as CSV"
				>
					Download CSV
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={() => void downloadPdf()}
					aria-label="Download billing statement as PDF"
				>
					Download PDF
				</Button>
			</div>
		</div>
	)
}
