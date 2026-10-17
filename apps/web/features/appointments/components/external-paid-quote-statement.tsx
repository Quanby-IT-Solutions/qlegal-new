"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"

import {
	downloadExternalPaidQuoteStatement,
	type ExternalPaidQuoteStatementInput,
} from "../lib/external-paid-quote-statement-pdf"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export const ZERO_PLATFORM_FEE_HELPER =
	"A ₱0 fee is a billing arrangement. Enter the fee the client already paid outside QLegal. They will not be charged on the platform."

export function ExternalPaidQuoteStatement(props: ExternalPaidQuoteStatementInput) {
	const [downloading, setDownloading] = React.useState(false)
	const lines = props.lines.length > 0 ? props.lines : [{ label: "Notarial service" }]

	async function handleDownload() {
		setDownloading(true)
		try {
			await downloadExternalPaidQuoteStatement(props)
		} catch {
			toast.error("Could not download the billing arrangement")
		} finally {
			setDownloading(false)
		}
	}

	return (
		<div className="space-y-3 rounded-lg border p-3 text-sm">
			<div>
				<p className="font-medium">Billing arrangement</p>
				<p className="text-muted-foreground text-xs">Nothing due on QLegal.</p>
			</div>
			<ul className="space-y-1">
				{lines.map((line, index) => (
					<li key={`${line.label}-${index}`}>{line.label}</li>
				))}
			</ul>
			<p className="font-medium tabular-nums">
				Billing arrangement: {formatPhp(props.externalPaidFeePhp)}
			</p>
			<p className="font-medium tabular-nums">Amount due on QLegal: {formatPhp(0)}</p>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() => void handleDownload()}
				disabled={downloading}
			>
				{downloading ? "Preparing…" : "Download billing arrangement"}
			</Button>
		</div>
	)
}
