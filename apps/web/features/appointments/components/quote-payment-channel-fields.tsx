"use client"

import * as React from "react"

import {
	CLIENT_BILLING_INELIGIBLE_REASON_LABELS,
	WAIVED_FEE_PLATFORM_BALANCE_MESSAGE,
	EXTERNAL_PAYMENT_METHOD_LABELS,
	ExternalPaymentDetailsSchema,
	type ClientBillingEligibility,
	type ExternalPaymentDetails,
	type ExternalPaymentMethod,
	type QuotePaymentChannel,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"

const METHODS: ExternalPaymentMethod[] = ["gcash", "maya", "bank_transfer"]

type ExternalPaymentDraft = {
	method: ExternalPaymentMethod
	accountName: string
	accountNumber: string
	bankName: string
	instructions: string
}

type DraftErrors = Partial<Record<keyof ExternalPaymentDraft, string>>

export type QuoteRetainerDraftInput = {
	monthlyAmountPhp: string
	coverage: string
	startsOn: string
	companyName: string
}

/** Monthly retainer is a credit pool; one transaction records per-document book prices. */
export type BillingArrangementKind = "retainer" | "one_transaction"

function manilaToday(): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(new Date())
}

function emptyRetainerDraft(): QuoteRetainerDraftInput {
	return { monthlyAmountPhp: "", coverage: "", startsOn: manilaToday(), companyName: "" }
}

/** Parsed retainer for a quote that has no agreement yet, or the first field error. */
export function quoteRetainerDraft(
	input: QuoteRetainerDraftInput,
	opts?: { requireCompany?: boolean }
):
	| {
			ok: true
			monthlyAmountPhp: number
			coverage: string
			startsOn: string
			companyName: string | null
	  }
	| { ok: false; message: string } {
	const amount = Number.parseInt(input.monthlyAmountPhp, 10)
	if (!Number.isInteger(amount) || amount < 1) {
		return { ok: false, message: "Enter the monthly retainer amount." }
	}
	const coverage = input.coverage.trim()
	if (coverage.length === 0) {
		return { ok: false, message: "Describe what the retainer covers." }
	}
	if (coverage.length > 500) {
		return { ok: false, message: "Coverage must be 500 characters or fewer." }
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) {
		return { ok: false, message: "Choose the date the retainer starts." }
	}
	const companyName = input.companyName.trim()
	if (opts?.requireCompany && companyName.length === 0) {
		return { ok: false, message: "Enter the company name." }
	}
	if (companyName.length > 200) {
		return { ok: false, message: "Company must be 200 characters or fewer." }
	}
	return {
		ok: true,
		monthlyAmountPhp: amount,
		coverage,
		startsOn: input.startsOn,
		companyName: companyName || null,
	}
}

function draftFromSaved(saved: ExternalPaymentDetails | null | undefined): ExternalPaymentDraft {
	return {
		method: saved?.method ?? "gcash",
		accountName: saved?.accountName ?? "",
		accountNumber: saved?.accountNumber ?? "",
		bankName: saved?.bankName ?? "",
		instructions: saved?.instructions ?? "",
	}
}

export type QuotePaymentSelection =
	| { paymentChannel: "altpaynet" }
	| { paymentChannel: "external"; externalPayment: ExternalPaymentDetails }
	| { paymentChannel: "cash" }
	| { paymentChannel: "billing_arrangement" }
	| { paymentChannel: "waived" }

/**
 * Draft state for the send-quote payment picker. Re-seeds from the ENP's last-used
 * external details each time the dialog opens; defaults to external when they exist.
 */
export function useQuotePaymentChannelDraft({
	open,
	saved,
	altpaynetEnabled = true,
}: {
	open: boolean
	saved: ExternalPaymentDetails | null | undefined
	/** When false, a selected AltPayNet channel moves to external. */
	altpaynetEnabled?: boolean
}) {
	const savedKey = JSON.stringify(saved ?? null)
	const altpaynetEnabledRef = React.useRef(altpaynetEnabled)
	const [channel, setChannel] = React.useState<QuotePaymentChannel>(() =>
		altpaynetEnabled ? "altpaynet" : "external"
	)
	const [draft, setDraft] = React.useState<ExternalPaymentDraft>(() => draftFromSaved(saved))
	const [errors, setErrors] = React.useState<DraftErrors>({})
	const [retainerDraft, setRetainerDraft] = React.useState<QuoteRetainerDraftInput>(emptyRetainerDraft)
	const [billingArrangementKind, setBillingArrangementKind] =
		React.useState<BillingArrangementKind>("retainer")

	React.useEffect(() => {
		altpaynetEnabledRef.current = altpaynetEnabled
	}, [altpaynetEnabled])

	React.useEffect(() => {
		if (!open) return
		const parsed = JSON.parse(savedKey) as ExternalPaymentDetails | null
		setChannel(parsed ? "external" : altpaynetEnabledRef.current ? "altpaynet" : "external")
		setDraft(draftFromSaved(parsed))
		setErrors({})
		setRetainerDraft(emptyRetainerDraft())
		setBillingArrangementKind("retainer")
	}, [open, savedKey])

	React.useEffect(() => {
		if (altpaynetEnabled) return
		setChannel(current => (current === "altpaynet" ? "external" : current))
	}, [altpaynetEnabled])

	const patchRetainerDraft = React.useCallback((patch: Partial<QuoteRetainerDraftInput>) => {
		setRetainerDraft(current => ({ ...current, ...patch }))
	}, [])

	const patchDraft = React.useCallback((patch: Partial<ExternalPaymentDraft>) => {
		setDraft(current => ({ ...current, ...patch }))
		setErrors(current => {
			const next = { ...current }
			for (const key of Object.keys(patch) as (keyof ExternalPaymentDraft)[]) delete next[key]
			return next
		})
	}, [])

	/** Validates the draft; returns null (and shows field errors) when invalid. */
	const resolve = React.useCallback((): QuotePaymentSelection | null => {
		if (channel === "altpaynet") return { paymentChannel: "altpaynet" }
		if (channel === "cash") return { paymentChannel: "cash" }
		if (channel === "billing_arrangement") return { paymentChannel: "billing_arrangement" }
		if (channel === "waived") return { paymentChannel: "waived" }
		const parsed = ExternalPaymentDetailsSchema.safeParse({
			method: draft.method,
			accountName: draft.accountName,
			accountNumber: draft.accountNumber.replace(/\s+/g, ""),
			bankName: draft.method === "bank_transfer" ? draft.bankName : undefined,
			instructions: draft.instructions.trim() || undefined,
		})
		if (!parsed.success) {
			const next: DraftErrors = {}
			for (const issue of parsed.error.issues) {
				const key = issue.path[0] as keyof ExternalPaymentDraft | undefined
				if (key && !next[key]) next[key] = issue.message
			}
			setErrors(next)
			return null
		}
		return { paymentChannel: "external", externalPayment: parsed.data }
	}, [channel, draft])

	return {
		channel,
		setChannel,
		draft,
		patchDraft,
		errors,
		resolve,
		retainerDraft,
		patchRetainerDraft,
		billingArrangementKind,
		setBillingArrangementKind,
	}
}

export type QuotePaymentChannelDraft = ReturnType<typeof useQuotePaymentChannelDraft>

function FieldError({ id, message }: { id: string; message?: string }) {
	return message ? (
		<p id={id} className="text-destructive text-xs">
			{message}
		</p>
	) : null
}

export const RETAINER_REQUIRED_FOR_BILLING_MESSAGE =
	"Set a monthly retainer on this client's billing account first."

export const ONE_TRANSACTION_REQUIRES_FEE_MESSAGE =
	"Enter a notarial book price on each document for a one-transaction billing arrangement."

export const RETAINER_EXCEEDS_REMAINING_MESSAGE =
	"Document fees exceed the retainer remaining this month."

export function quoteSendPaymentSelection(args: {
	totalPhp: number
	selection: QuotePaymentSelection | null
	billingEligible: boolean
	hasActiveRetainer: boolean
	/** Required when selection is billing_arrangement. Defaults to retainer for older callers. */
	billingArrangementKind?: BillingArrangementKind
	/** Remaining credit when an active retainer exists. Ignored when setting up a new retainer. */
	retainerRemainingPhp?: number | null
}):
	| { ok: true; payment: QuotePaymentSelection; externalPaidFeePhp?: number }
	| { ok: false; message: string } {
	if (args.selection?.paymentChannel === "waived") {
		if (args.totalPhp !== 0) {
			return { ok: false, message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE }
		}
		return { ok: true, payment: { paymentChannel: "waived" } }
	}
	if (args.selection?.paymentChannel === "billing_arrangement") {
		if (!args.billingEligible) {
			return { ok: false, message: CLIENT_BILLING_INELIGIBLE_REASON_LABELS.no_account }
		}
		const kind = args.billingArrangementKind ?? "retainer"
		if (kind === "one_transaction") {
			if (args.totalPhp < 1) {
				return { ok: false, message: ONE_TRANSACTION_REQUIRES_FEE_MESSAGE }
			}
			return {
				ok: true,
				payment: { paymentChannel: "billing_arrangement" },
				externalPaidFeePhp: args.totalPhp,
			}
		}
		if (!args.hasActiveRetainer) {
			return { ok: false, message: RETAINER_REQUIRED_FOR_BILLING_MESSAGE }
		}
		if (
			args.totalPhp > 0 &&
			typeof args.retainerRemainingPhp === "number" &&
			args.totalPhp > args.retainerRemainingPhp
		) {
			return {
				ok: false,
				message: `${RETAINER_EXCEEDS_REMAINING_MESSAGE} ₱${args.retainerRemainingPhp.toLocaleString("en-PH")} left this month.`,
			}
		}
		return { ok: true, payment: { paymentChannel: "billing_arrangement" } }
	}
	if (args.totalPhp === 0) {
		return { ok: false, message: "Choose waive or a billing arrangement for a ₱0 quote." }
	}
	if (!args.selection) return { ok: false, message: "Check the payment details before sending" }
	return { ok: true, payment: args.selection }
}

/** Settlement UI that keeps billing/waive visible even when one-transaction fees are > ₱0. */
export function isBillingArrangementSettlement(channel: QuotePaymentChannel): boolean {
	return channel === "billing_arrangement" || channel === "waived"
}

export function QuotePaymentChannelFields({
	state,
	disabled,
	idPrefix = "quote-payment",
	showOutright = true,
	showWaiver = false,
	altpaynetEnabled = true,
	allowCash = false,
	eligibility,
}: {
	state: QuotePaymentChannelDraft
	disabled?: boolean
	idPrefix?: string
	/** AltPayNet and external apply only when the client still owes a platform fee. */
	showOutright?: boolean
	/** Waive is available when the platform total is ₱0. */
	showWaiver?: boolean
	altpaynetEnabled?: boolean
	/** Cash is available on remote and in-person notarization quotes. */
	allowCash?: boolean
	eligibility?: ClientBillingEligibility | null
}) {
	const {
		channel,
		setChannel,
		draft,
		patchDraft,
		errors,
		retainerDraft,
		patchRetainerDraft,
		billingArrangementKind,
		setBillingArrangementKind,
	} = state
	const isBank = draft.method === "bank_transfer"
	const retainer = eligibility?.account?.activeRetainer ?? null
	const billingEligible = Boolean(eligibility?.eligible)
	const canGrantBilling = eligibility?.reason === "no_account"
	const canUseBilling = billingEligible || canGrantBilling
	const showBilling = eligibility !== undefined && eligibility !== null
	const showRetainerForm =
		channel === "billing_arrangement" &&
		canUseBilling &&
		billingArrangementKind === "retainer" &&
		retainer === null
	const showArrangementKinds = channel === "billing_arrangement" && canUseBilling

	React.useEffect(() => {
		if (!showOutright && channel !== "waived" && channel !== "billing_arrangement") {
			setChannel("waived")
		}
		if (!showWaiver && channel === "waived") {
			setChannel(altpaynetEnabled ? "altpaynet" : "external")
		}
		if (!altpaynetEnabled && channel === "altpaynet") setChannel("external")
		if (!allowCash && channel === "cash") {
			setChannel(altpaynetEnabled ? "altpaynet" : "external")
		}
		if (channel === "billing_arrangement" && eligibility && !canUseBilling) {
			setChannel(showOutright ? (altpaynetEnabled ? "altpaynet" : "external") : "waived")
		}
	}, [
		allowCash,
		altpaynetEnabled,
		canUseBilling,
		channel,
		eligibility,
		setChannel,
		showOutright,
		showWaiver,
	])

	React.useEffect(() => {
		const existingCompany = eligibility?.account?.companyName?.trim()
		if (!showRetainerForm || !existingCompany || retainerDraft.companyName.trim()) return
		patchRetainerDraft({ companyName: existingCompany })
	}, [
		eligibility?.account?.companyName,
		patchRetainerDraft,
		retainerDraft.companyName,
		showRetainerForm,
	])

	const billingHint = !canUseBilling
		? eligibility?.reason
			? `${CLIENT_BILLING_INELIGIBLE_REASON_LABELS[eligibility.reason]}.`
			: "Checking the client's billing account..."
		: canGrantBilling
			? "Grant a billing account and set a monthly retainer below. Client pays ₱0 on the platform."
			: "Client pays ₱0 on the platform. Choose monthly retainer or one transaction."

	const retainerHint = retainer
		? `₱${(retainer.remainingPhp ?? retainer.monthlyAmountPhp).toLocaleString("en-PH")} of ₱${retainer.monthlyAmountPhp.toLocaleString("en-PH")} left this month. Document fees deduct from this pool; client pays ₱0 on the platform.`
		: "Set the monthly credit pool below. Document fees on each quote deduct from the remaining balance; client pays ₱0 on the platform."

	return (
		<fieldset className="space-y-3 rounded-lg border p-3" disabled={disabled}>
			<legend className="px-1 text-sm font-medium">
				{showOutright ? "How the client pays" : "How this ₱0 quote is recorded"}
			</legend>
			<RadioGroup
				value={
					showOutright
						? channel
						: channel === "billing_arrangement"
							? "billing_arrangement"
							: "waived"
				}
				onValueChange={value => setChannel(value as QuotePaymentChannel)}
				className="gap-2"
			>
				{showOutright ? (
					<>
						{altpaynetEnabled ? (
							<label className="flex items-start gap-2 text-sm">
								<RadioGroupItem
									value="altpaynet"
									aria-label="AltPayNet e-invoice"
									className="mt-0.5"
								/>
								<span>
									<span className="font-medium">AltPayNet e-invoice</span>
									<span className="text-muted-foreground block text-xs">
										The client gets an e-Snapped invoice and payment is confirmed automatically.
									</span>
								</span>
							</label>
						) : null}
						{allowCash ? (
							<label className="flex items-start gap-2 text-sm">
								<RadioGroupItem value="cash" aria-label="Cash" className="mt-0.5" />
								<span>
									<span className="font-medium">Cash</span>
									<span className="text-muted-foreground block text-xs">
										The client pays you in cash. No e-invoice and no proof upload.
									</span>
								</span>
							</label>
						) : null}
						<label className="flex items-start gap-2 text-sm">
							<RadioGroupItem
								value="external"
								aria-label="External (GCash, Maya, bank transfer)"
								className="mt-0.5"
							/>
							<span>
								<span className="font-medium">External (GCash, Maya, bank transfer)</span>
								<span className="text-muted-foreground block text-xs">
									The client pays you directly and uploads proof. You confirm the payment.
								</span>
							</span>
						</label>
					</>
				) : showWaiver ? (
					<label className="flex items-start gap-2 text-sm">
						<RadioGroupItem value="waived" aria-label="Waive notarial fee" className="mt-0.5" />
						<span>
							<span className="font-medium">Waive notarial fee</span>
							<span className="text-muted-foreground block text-xs">
								Nothing is collected. The notarial book shows ₱0 and your remarks. No invoice and
								no statement line.
							</span>
						</span>
					</label>
				) : null}
				{showBilling ? (
					<label
						className={`flex items-start gap-2 text-sm ${canUseBilling ? "" : "opacity-60"}`}
					>
						<RadioGroupItem
							value="billing_arrangement"
							aria-label={`Billing arrangement (paid outside ${brand.shortName})`}
							className="mt-0.5"
							disabled={!canUseBilling}
						/>
						<span>
							<span className="font-medium">Billing arrangement (paid outside {brand.shortName})</span>
							<span className="text-muted-foreground block text-xs">{billingHint}</span>
						</span>
					</label>
				) : null}
			</RadioGroup>

			{showArrangementKinds ? (
				<RadioGroup
					value={billingArrangementKind}
					onValueChange={value => setBillingArrangementKind(value as BillingArrangementKind)}
					className="ml-6 gap-2 border-l pl-3"
					aria-label="Billing arrangement kind"
				>
					<label className="flex items-start gap-2 text-sm">
						<RadioGroupItem value="retainer" aria-label="Monthly retainer" className="mt-0.5" />
						<span>
							<span className="font-medium">Monthly retainer</span>
							<span className="text-muted-foreground block text-xs">{retainerHint}</span>
						</span>
					</label>
					<label className="flex items-start gap-2 text-sm">
						<RadioGroupItem
							value="one_transaction"
							aria-label="One transaction"
							className="mt-0.5"
						/>
						<span>
							<span className="font-medium">One transaction</span>
							<span className="text-muted-foreground block text-xs">
								Set a price on each document. The client still pays ₱0 on the platform; those
								amounts appear on the notarial book and the billing statement.
							</span>
						</span>
					</label>
				</RadioGroup>
			) : null}

			{showRetainerForm ? (
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div className="space-y-1 sm:col-span-2">
						<Label className="text-xs" htmlFor={`${idPrefix}-retainer-company`}>
							Company
						</Label>
						<Input
							id={`${idPrefix}-retainer-company`}
							maxLength={200}
							placeholder="e.g. Acme Holdings Inc."
							value={retainerDraft.companyName}
							onChange={event => patchRetainerDraft({ companyName: event.target.value })}
						/>
					</div>
					<div className="space-y-1">
						<Label className="text-xs" htmlFor={`${idPrefix}-retainer-amount`}>
							Monthly amount (PHP)
						</Label>
						<Input
							id={`${idPrefix}-retainer-amount`}
							type="number"
							min={1}
							step={1}
							inputMode="numeric"
							placeholder="e.g. 10000"
							value={retainerDraft.monthlyAmountPhp}
							onChange={event => patchRetainerDraft({ monthlyAmountPhp: event.target.value })}
						/>
					</div>
					<div className="space-y-1">
						<Label className="text-xs" htmlFor={`${idPrefix}-retainer-start`}>
							Starts
						</Label>
						<Input
							id={`${idPrefix}-retainer-start`}
							type="date"
							value={retainerDraft.startsOn}
							onChange={event => patchRetainerDraft({ startsOn: event.target.value })}
						/>
					</div>
					<div className="space-y-1 sm:col-span-2">
						<Label className="text-xs" htmlFor={`${idPrefix}-retainer-coverage`}>
							What it covers
						</Label>
						<Textarea
							id={`${idPrefix}-retainer-coverage`}
							rows={2}
							maxLength={500}
							placeholder="Secretary’s certificates, board resolutions, bank signature cards"
							value={retainerDraft.coverage}
							onChange={event => patchRetainerDraft({ coverage: event.target.value })}
						/>
					</div>
				</div>
			) : null}

			{channel === "external" ? (
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div className="space-y-1">
						<Label className="text-xs" htmlFor={`${idPrefix}-method`}>
							Payment method
						</Label>
						<Select
							value={draft.method}
							onValueChange={value => patchDraft({ method: value as ExternalPaymentMethod })}
						>
							<SelectTrigger id={`${idPrefix}-method`} className="w-full min-w-0">
								<span className="truncate text-left">
									{EXTERNAL_PAYMENT_METHOD_LABELS[draft.method]}
								</span>
							</SelectTrigger>
							<SelectContent>
								{METHODS.map(method => (
									<SelectItem key={method} value={method}>
										{EXTERNAL_PAYMENT_METHOD_LABELS[method]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{isBank ? (
						<div className="space-y-1">
							<Label className="text-xs" htmlFor={`${idPrefix}-bank`}>
								Bank name
							</Label>
							<Input
								id={`${idPrefix}-bank`}
								value={draft.bankName}
								placeholder="e.g. BDO"
								aria-invalid={Boolean(errors.bankName)}
								onChange={e => patchDraft({ bankName: e.target.value })}
							/>
							<FieldError id={`${idPrefix}-bank-error`} message={errors.bankName} />
						</div>
					) : null}
					<div className="space-y-1">
						<Label className="text-xs" htmlFor={`${idPrefix}-account-name`}>
							Account name
						</Label>
						<Input
							id={`${idPrefix}-account-name`}
							value={draft.accountName}
							aria-invalid={Boolean(errors.accountName)}
							onChange={e => patchDraft({ accountName: e.target.value })}
						/>
						<FieldError id={`${idPrefix}-account-name-error`} message={errors.accountName} />
					</div>
					<div className="space-y-1">
						<Label className="text-xs" htmlFor={`${idPrefix}-account-number`}>
							{isBank ? "Account number" : "Mobile number"}
						</Label>
						<Input
							id={`${idPrefix}-account-number`}
							inputMode="numeric"
							value={draft.accountNumber}
							placeholder={isBank ? "e.g. 0012-3456-7890" : "09XXXXXXXXX"}
							aria-invalid={Boolean(errors.accountNumber)}
							onChange={e => patchDraft({ accountNumber: e.target.value })}
						/>
						<FieldError id={`${idPrefix}-account-number-error`} message={errors.accountNumber} />
					</div>
					<div className="space-y-1 sm:col-span-2">
						<Label className="text-xs" htmlFor={`${idPrefix}-instructions`}>
							Instructions for the client (optional)
						</Label>
						<Textarea
							id={`${idPrefix}-instructions`}
							rows={2}
							maxLength={500}
							value={draft.instructions}
							placeholder="e.g. Put your booking name in the reference"
							onChange={e => patchDraft({ instructions: e.target.value })}
						/>
					</div>
					<p className="text-muted-foreground text-xs sm:col-span-2">
						These details are saved for your next quote.
					</p>
				</div>
			) : null}
		</fieldset>
	)
}
