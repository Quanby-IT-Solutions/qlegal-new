"use client"

import * as React from "react"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"

import {
	downloadExternalPaidQuoteStatement,
	downloadExternalPaidQuoteStatementCsv,
	type ExternalPaidQuoteStatementInput,
} from "../lib/external-paid-quote-statement-pdf"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export const ZERO_PLATFORM_FEE_HELPER = `A ₱0 fee is a billing arrangement. Enter the fee the client already paid outside ${brand.shortName}. They will not be charged on the platform.`

export const BILLING_ARRANGEMENT_FEE_HELP = `Enter the amount the client already paid you outside ${brand.shortName}. This quote stays ₱0 on the platform, so the client is not charged here and nothing is added to their ${brand.shortName} bill. The amount is saved on the billing arrangement statement. CSV and PDF downloads are available after the notarization is complete.`

export function FeeRemarksField({
	id,
	value,
	onChange,
	required,
	disabled,
}: {
	id: string
	value: string
	onChange: (value: string) => void
	required: boolean
	disabled?: boolean
}) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id}>Remarks</Label>
			<Textarea
				id={id}
				value={value}
				required={required}
				disabled={disabled}
				rows={2}
				maxLength={500}
				placeholder={required ? "Why is this fee ₱0?" : "Optional note for the notarial book"}
				onChange={event => onChange(event.target.value)}
			/>
		</div>
	)
}

function ReceiptRow({
	label,
	amountPhp,
	emphasis = false,
}: {
	label: string
	amountPhp: number
	emphasis?: boolean
}) {
	return (
		<div
			className={cn(
				"grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3",
				emphasis && "border-foreground/15 border-t pt-2"
			)}
		>
			<span className={cn(emphasis ? "text-xs font-semibold tracking-wide uppercase" : "text-muted-foreground")}>
				{label}
			</span>
			<span className={cn("text-right tabular-nums", emphasis && "text-base font-semibold")}>
				{formatPhp(amountPhp)}
			</span>
		</div>
	)
}

export function ExternalPaidQuoteStatement({
	canDownload = false,
	...props
}: ExternalPaidQuoteStatementInput & { canDownload?: boolean }) {
	const [busy, setBusy] = React.useState<"csv" | "pdf" | null>(null)
	const lines = props.lines.length > 0 ? props.lines : [{ label: "Notarial service" }]

	function handleCsv() {
		setBusy("csv")
		try {
			downloadExternalPaidQuoteStatementCsv(props)
			toast.success("Billing arrangement CSV downloaded.")
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setBusy(null)
		}
	}

	async function handlePdf() {
		setBusy("pdf")
		try {
			await downloadExternalPaidQuoteStatement(props)
			toast.success("Billing arrangement PDF downloaded.")
		} catch {
			toast.error("Could not generate PDF.")
		} finally {
			setBusy(null)
		}
	}

	return (
		<div className="bg-card space-y-3 rounded-lg border p-3 text-sm">
			<div>
				<p className="font-medium">Billing arrangement</p>
				<ul className="text-muted-foreground mt-1 space-y-0.5 text-xs">
					{lines.map((line, index) => (
						<li key={`${line.label}-${index}`}>{line.label}</li>
					))}
				</ul>
			</div>
			<div className="space-y-2 text-xs" aria-label="Billing arrangement receipt">
				<ReceiptRow label="Billing arrangement" amountPhp={props.externalPaidFeePhp} />
				<ReceiptRow label={`Amount due on ${brand.shortName}`} amountPhp={0} />
				<ReceiptRow label="Total" amountPhp={0} emphasis />
			</div>
			<div className="rounded-md border px-3 py-2.5 text-xs">
				<p className="font-medium">Nothing due on {brand.shortName}.</p>
			</div>
			{canDownload ? (
				<div className="flex justify-end gap-1">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy !== null}
						onClick={handleCsv}
						aria-label="Download billing arrangement as CSV"
					>
						{busy === "csv" ? (
							<HugeiconsIcon icon={Loading03Icon} className="size-3.5 animate-spin" strokeWidth={2} />
						) : (
							<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
						)}
						CSV
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy !== null}
						onClick={() => void handlePdf()}
						aria-label="Download billing arrangement as PDF"
					>
						{busy === "pdf" ? (
							<HugeiconsIcon icon={Loading03Icon} className="size-3.5 animate-spin" strokeWidth={2} />
						) : (
							<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
						)}
						PDF
					</Button>
				</div>
			) : null}
		</div>
	)
}
