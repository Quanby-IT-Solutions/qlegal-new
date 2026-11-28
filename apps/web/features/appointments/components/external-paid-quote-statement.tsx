"use client"

import * as React from "react"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	isBareOtherFeeRemarks,
	matchNotarialFeeReasonPreset,
	NOTARIAL_FEE_REASON_OPTIONS,
	NOTARIAL_FEE_REASON_OTHER,
	NOTARIAL_FEE_RETAINER_REMARK,
	notarialFeeReasonDisplay,
	parseQuotedFeePhp,
	parseStoredNotarialFeeRemarks,
	persistedNotarialQuoteFeeRemarks,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { isLockedRenotarizationFeeRemarks } from "@/features/registry/lib/renotarization-handoff"

import {
	downloadExternalPaidQuoteStatement,
	downloadExternalPaidQuoteStatementCsv,
	type ExternalPaidQuoteStatementInput,
} from "../lib/external-paid-quote-statement-pdf"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export const ZERO_PLATFORM_FEE_HELPER = `A ₱0 fee is not charged on ${brand.shortName}. If the whole quote is ₱0, the client only needs to accept — add a remark so they know why.`

/** Consultation quotes have no notarial book / pro-bono remarks. */
export const ZERO_CONSULTATION_FEE_HELPER = `A ₱0 consultation fee is not charged on ${brand.shortName}. The client can accept the quote without a payment step.`

/**
 * Non-consultation Send Quote lines always show remarks for the notarial book.
 * Consultation quotes have no notarial-book remarks field.
 */
export function showSendQuoteFeeRemarks(isConsultation: boolean): boolean {
	return !isConsultation
}

/**
 * Non-consultation Send Quote lines show the ₱0 platform helper only when the
 * parsed fee is exactly ₱0. Empty and invalid fee text parses as ₱0.
 * A rate or reason is always required on notarial lines; this helper only
 * explains the ₱0 platform charge.
 */
export function showSendQuoteZeroFeeControls(feePhp: unknown, isConsultation: boolean): boolean {
	return showSendQuoteFeeRemarks(isConsultation) && parseQuotedFeePhp(feePhp) === 0
}

/**
 * Remark sent with a new quote line. Empty drafts are omitted; otherwise the
 * trimmed remark is included for both ₱0 and charged notarial lines.
 */
export function quoteLineFeeRemarksForSubmit(input: {
	feePhp: unknown
	feeRemarks: string
	isConsultation: boolean
}): string | null {
	void input.feePhp
	void input.isConsultation
	return persistedNotarialQuoteFeeRemarks({
		feePhp: parseQuotedFeePhp(input.feePhp),
		feeRemarks: input.feeRemarks,
		isConsultation: input.isConsultation,
	})
}

/** True when `value` is a stored preset, not an in-progress Other draft with leftover spaces. */
function isExactNotarialFeePreset(value: string): boolean {
	return value === value.trim() && matchNotarialFeeReasonPreset(value) !== null
}

export function FeeRemarksField({
	id,
	value,
	onChange,
	required = true,
	disabled,
	"aria-invalid": ariaInvalid,
	"aria-describedby": ariaDescribedBy,
}: {
	"id": string
	"value": string
	"onChange": (value: string) => void
	"required"?: boolean
	"disabled"?: boolean
	"aria-invalid"?: boolean
	"aria-describedby"?: string
}) {
	const parsed = parseStoredNotarialFeeRemarks(value)
	const [choseOther, setChoseOther] = React.useState(
		() => isBareOtherFeeRemarks(value) || parsed.reason === NOTARIAL_FEE_REASON_OTHER
	)

	React.useEffect(() => {
		if (value === NOTARIAL_FEE_RETAINER_REMARK) onChange("")
	}, [onChange, value])

	React.useEffect(() => {
		if (isExactNotarialFeePreset(value)) {
			setChoseOther(false)
			return
		}
		if (
			isBareOtherFeeRemarks(value) ||
			(value.trim() !== "" && matchNotarialFeeReasonPreset(value) === null)
		) {
			setChoseOther(true)
		}
	}, [value])

	// Bind the textarea to the raw stored string so spaces/newlines are not
	// stripped on each keystroke by parseStoredNotarialFeeRemarks().trim().
	const showRemarks =
		choseOther ||
		isBareOtherFeeRemarks(value) ||
		(value.trim() !== "" && !isExactNotarialFeePreset(value))
	const selected = showRemarks ? NOTARIAL_FEE_REASON_OTHER : parsed.reason || null
	const selectedOption = NOTARIAL_FEE_REASON_OPTIONS.find(option => option.value === selected)
	const remarksValue = isBareOtherFeeRemarks(value) || value === "" ? "" : value
	const lockedRenotarization = isLockedRenotarizationFeeRemarks(value)
	const fieldDisabled = Boolean(disabled || lockedRenotarization)

	return (
		<div className="space-y-1.5">
			<Label htmlFor={`${id}-reason`}>Remarks</Label>
			<Select
				value={selected}
				onValueChange={next => {
					if (lockedRenotarization || typeof next !== "string") return
					if (next === NOTARIAL_FEE_REASON_OTHER) {
						setChoseOther(true)
						onChange(
							parsed.reason === NOTARIAL_FEE_REASON_OTHER && remarksValue
								? remarksValue
								: NOTARIAL_FEE_REASON_OTHER
						)
						return
					}
					setChoseOther(false)
					onChange(next)
				}}
				disabled={fieldDisabled}
			>
				<SelectTrigger
					id={`${id}-reason`}
					aria-label="Remarks"
					aria-invalid={ariaInvalid || undefined}
					aria-describedby={showRemarks ? undefined : ariaDescribedBy}
					className="h-auto w-full min-w-0 py-2"
				>
					<SelectValue className={selectedOption ? undefined : "text-muted-foreground"}>
						{selectedOption?.label ?? "Choose a rate or reason"}
					</SelectValue>
				</SelectTrigger>
				<SelectContent className="w-max max-w-[min(28rem,var(--available-width))] min-w-(--anchor-width)">
					{NOTARIAL_FEE_REASON_OPTIONS.map(option => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{showRemarks ? (
				<>
					<Label htmlFor={id}>Remarks</Label>
					<Textarea
						id={id}
						value={remarksValue}
						onChange={event => {
							if (lockedRenotarization) return
							const next = event.target.value
							onChange(next === "" ? NOTARIAL_FEE_REASON_OTHER : next)
						}}
						placeholder="Explain the rate or reason"
						aria-label={required ? "Required remarks" : "Remarks"}
						aria-invalid={ariaInvalid || undefined}
						aria-describedby={ariaDescribedBy}
						required={required}
						disabled={fieldDisabled}
						readOnly={lockedRenotarization || undefined}
						className="max-h-48 overflow-y-auto break-words whitespace-pre-wrap"
						rows={3}
					/>
				</>
			) : null}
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
			<span
				className={cn(
					emphasis ? "text-xs font-semibold tracking-wide uppercase" : "text-muted-foreground"
				)}
			>
				{label}
			</span>
			<span className={cn("text-right tabular-nums", emphasis && "text-base font-semibold")}>
				{formatPhp(amountPhp)}
			</span>
		</div>
	)
}

export function QuoteStatementOnlyNotice() {
	return (
		<div className="bg-card space-y-1 rounded-lg border p-3 text-sm">
			<p className="font-medium">Quote statement only</p>
			<p className="text-muted-foreground text-xs">
				Nothing is due on {brand.shortName}, and this quote is not added to a monthly statement.
			</p>
		</div>
	)
}

export function WaivedNotarialFeeNotice({ remarks }: { remarks: string[] }) {
	const lines = remarks
		.map(remark => notarialFeeReasonDisplay(remark))
		.filter(remark => remark.length > 0)
	return (
		<div className="bg-card space-y-2 rounded-lg border p-3 text-sm">
			<p className="font-medium">Notarial fee waived</p>
			<p className="text-muted-foreground text-xs">Nothing is due on {brand.shortName}.</p>
			{lines.length > 0 ? (
				<ul className="text-muted-foreground space-y-0.5 text-xs">
					{lines.map(remark => (
						<li key={remark}>{remark}</li>
					))}
				</ul>
			) : null}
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
							<HugeiconsIcon
								icon={Loading03Icon}
								className="size-3.5 animate-spin"
								strokeWidth={2}
							/>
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
							<HugeiconsIcon
								icon={Loading03Icon}
								className="size-3.5 animate-spin"
								strokeWidth={2}
							/>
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
