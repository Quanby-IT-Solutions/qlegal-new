"use client"

import * as React from "react"

import {
	EXTERNAL_PAYMENT_METHOD_LABELS,
	ExternalPaymentDetailsSchema,
	NOTARIAL_FEE_RETAINER_REMARK,
	WAIVED_FEE_PLATFORM_BALANCE_MESSAGE,
	type ClientBillingAvailableCompany,
	type ExternalPaymentDetails,
	type ExternalPaymentMethod,
	type QuotePaymentChannel,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { InlineGrantCompanyRetainerForm } from "@/features/client-billing/components/inline-grant-company-retainer-form"

import { PaymongoCardMethodLabel } from "./paymongo-card-brands"

const METHODS: ExternalPaymentMethod[] = ["gcash", "maya", "bank_transfer"]

type ExternalPaymentDraft = {
	method: ExternalPaymentMethod
	accountName: string
	accountNumber: string
	bankName: string
	instructions: string
}

type DraftErrors = Partial<Record<keyof ExternalPaymentDraft, string>>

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
	| { paymentChannel: "paymongo" }
	| { paymentChannel: "altpaynet" }
	| { paymentChannel: "external"; externalPayment: ExternalPaymentDetails }
	| { paymentChannel: "cash" }
	| { paymentChannel: "billing_arrangement"; billingCompanyId: string }
	| { paymentChannel: "waived" }

/**
 * Draft state for the send-quote payment picker. Re-seeds from the ENP's last-used
 * external details each time the dialog opens. Default is PayMongo when enabled,
 * otherwise External (GCash / Maya / bank transfer).
 */
export function useQuotePaymentChannelDraft({
	open,
	saved,
	altpaynetEnabled = true,
	allowExternal = true,
	paymongoEnabled = true,
}: {
	open: boolean
	saved: ExternalPaymentDetails | null | undefined
	/** When false, a selected AltPayNet channel moves to external. */
	altpaynetEnabled?: boolean
	/** When false (Certified True Copy), the default External channel moves to AltPayNet / cash. */
	allowExternal?: boolean
	/** When false, PayMongo stays visible but disabled; selection falls back to external. */
	paymongoEnabled?: boolean
}) {
	const savedKey = JSON.stringify(saved ?? null)
	const defaultChannel = (): QuotePaymentChannel => {
		if (paymongoEnabled) return "paymongo"
		if (allowExternal) return "external"
		return altpaynetEnabled ? "altpaynet" : "cash"
	}
	const [channel, setChannel] = React.useState<QuotePaymentChannel>(defaultChannel)
	const [draft, setDraft] = React.useState<ExternalPaymentDraft>(() => draftFromSaved(saved))
	const [errors, setErrors] = React.useState<DraftErrors>({})
	const [billingCompanyId, setBillingCompanyId] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		const parsed = JSON.parse(savedKey) as ExternalPaymentDetails | null
		setChannel(defaultChannel())
		setDraft(draftFromSaved(parsed))
		setErrors({})
		setBillingCompanyId(null)
	}, [open, savedKey, paymongoEnabled, allowExternal, altpaynetEnabled])

	React.useEffect(() => {
		if (altpaynetEnabled) return
		setChannel(current =>
			current === "altpaynet" ? (allowExternal ? "external" : "cash") : current
		)
	}, [altpaynetEnabled, allowExternal])

	React.useEffect(() => {
		if (paymongoEnabled) return
		setChannel(current =>
			current === "paymongo"
				? allowExternal
					? "external"
					: altpaynetEnabled
						? "altpaynet"
						: "cash"
				: current
		)
	}, [paymongoEnabled, allowExternal, altpaynetEnabled])

	// Runs after the reset above, so a quote that forbids External (Certified True Copy,
	// RON-126) never lands on it — the fields' own fallback would be overwritten by the reset.
	React.useEffect(() => {
		if (allowExternal) return
		setChannel(current =>
			current === "external" ? (altpaynetEnabled ? "altpaynet" : "cash") : current
		)
	}, [allowExternal, altpaynetEnabled, open, savedKey])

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
		if (channel === "paymongo") return { paymentChannel: "paymongo" }
		if (channel === "altpaynet") return { paymentChannel: "altpaynet" }
		if (channel === "cash") return { paymentChannel: "cash" }
		if (channel === "billing_arrangement") {
			if (!billingCompanyId) return null
			return { paymentChannel: "billing_arrangement", billingCompanyId }
		}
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
	}, [billingCompanyId, channel, draft])

	return {
		channel,
		setChannel,
		draft,
		patchDraft,
		errors,
		resolve,
		billingCompanyId,
		setBillingCompanyId,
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
	"Save a company retainer under Billing arrangement, then send the quote."

export const RETAINER_EXCEEDS_REMAINING_MESSAGE =
	"Document fees exceed the retainer remaining this month."

export const BILLING_COMPANY_REQUIRED_MESSAGE = "Select a billing company with a monthly retainer."

function billingCompanySelectLabel(company: ClientBillingAvailableCompany): string {
	const remaining = company.activeRetainer.remainingPhp.toLocaleString("en-PH")
	return `${company.companyName} · ₱${remaining} left`
}

export function quoteSendPaymentSelection(args: {
	totalPhp: number
	selection: QuotePaymentSelection | null
	availableCompanies: ClientBillingAvailableCompany[]
	/** Consultation quotes never use waive / billing arrangement (notarization only). */
	isConsultation?: boolean
}):
	| {
			ok: true
			payment: QuotePaymentSelection
			billingCompanyId?: string
	  }
	| { ok: false; message: string } {
	if (args.isConsultation) {
		// ₱0 consultation sends with no waive / billing choice; nothing is collected.
		if (args.totalPhp === 0) return { ok: true, payment: { paymentChannel: "altpaynet" } }
		if (
			args.selection?.paymentChannel === "waived" ||
			args.selection?.paymentChannel === "billing_arrangement"
		) {
			return { ok: false, message: "Check the payment details before sending" }
		}
	}
	if (args.selection?.paymentChannel === "waived") {
		if (args.totalPhp !== 0) {
			return { ok: false, message: WAIVED_FEE_PLATFORM_BALANCE_MESSAGE }
		}
		return { ok: true, payment: { paymentChannel: "waived" } }
	}
	if (args.selection?.paymentChannel === "billing_arrangement") {
		if (args.totalPhp === 0) {
			return { ok: false, message: "Choose waive for a ₱0 quote." }
		}
		const companyId = args.selection.billingCompanyId?.trim()
		if (!companyId) {
			return { ok: false, message: BILLING_COMPANY_REQUIRED_MESSAGE }
		}
		const company = args.availableCompanies.find(item => item.id === companyId)
		if (!company) {
			return {
				ok: false,
				message:
					args.availableCompanies.length === 0
						? RETAINER_REQUIRED_FOR_BILLING_MESSAGE
						: BILLING_COMPANY_REQUIRED_MESSAGE,
			}
		}
		const remaining = company.activeRetainer.remainingPhp
		if (args.totalPhp > remaining) {
			return {
				ok: false,
				message: `${RETAINER_EXCEEDS_REMAINING_MESSAGE} ₱${remaining.toLocaleString("en-PH")} left this month.`,
			}
		}
		return {
			ok: true,
			payment: { paymentChannel: "billing_arrangement", billingCompanyId: companyId },
			billingCompanyId: companyId,
		}
	}
	if (args.totalPhp === 0) {
		return { ok: false, message: "Choose waive for a ₱0 quote." }
	}
	if (!args.selection) return { ok: false, message: "Check the payment details before sending" }
	return { ok: true, payment: args.selection }
}

/** Settlement UI that keeps billing/waive visible even when document fees are > ₱0. */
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
	paymongoEnabled = true,
	allowCash = false,
	availableCompanies = [],
	companiesLoading = false,
	allowBilling = true,
	allowInlineGrant = true,
	allowExternal = true,
}: {
	state: QuotePaymentChannelDraft
	disabled?: boolean
	idPrefix?: string
	/** AltPayNet and external apply only when the client still owes a platform fee. */
	showOutright?: boolean
	/** Waive is available when the platform total is ₱0. */
	showWaiver?: boolean
	altpaynetEnabled?: boolean
	/** When false, PayMongo stays listed but cannot be selected. */
	paymongoEnabled?: boolean
	/** Cash is available on remote and in-person notarization quotes. */
	allowCash?: boolean
	availableCompanies?: ClientBillingAvailableCompany[]
	companiesLoading?: boolean
	/** Billing arrangement is notarization-only; consultation quotes hide it. */
	allowBilling?: boolean
	/** Solo ENPs can grant a company inline; firm ENPs cannot. */
	allowInlineGrant?: boolean
	/** Outside payment with proof upload. Certified True Copy quotes hide it (RON-126). */
	allowExternal?: boolean
}) {
	const { channel, setChannel, draft, patchDraft, errors, billingCompanyId, setBillingCompanyId } =
		state
	const isBank = draft.method === "bank_transfer"
	const canUseBilling = availableCompanies.length > 0
	/** Billing arrangement covers a positive platform fee; ₱0 quotes use waive only. */
	const showBilling = allowBilling && showOutright
	const showCompanyPicker = channel === "billing_arrangement" && canUseBilling
	const canInlineGrant =
		allowInlineGrant && channel === "billing_arrangement" && !companiesLoading
	/** Empty list: form is always open. Existing companies: expand via "Add company retainer". */
	const [grantFormOpen, setGrantFormOpen] = React.useState(false)
	const showInlineGrantForm = canInlineGrant && (!canUseBilling || grantFormOpen)

	React.useEffect(() => {
		if (channel !== "billing_arrangement") setGrantFormOpen(false)
	}, [channel])

	React.useEffect(() => {
		const outrightFallback: QuotePaymentChannel = allowExternal
			? "external"
			: altpaynetEnabled
				? "altpaynet"
				: allowCash
					? "cash"
					: "external"
		if (!showOutright && channel !== "waived") {
			setChannel("waived")
		}
		if (!showBilling && channel === "billing_arrangement") {
			setChannel(showOutright ? outrightFallback : "waived")
		}
		if (!showWaiver && channel === "waived") {
			setChannel(outrightFallback)
		}
		if (!altpaynetEnabled && channel === "altpaynet") setChannel(outrightFallback)
		if (!paymongoEnabled && channel === "paymongo") setChannel(outrightFallback)
		if (!allowCash && channel === "cash") {
			setChannel(outrightFallback)
		}
		if (!allowExternal && channel === "external" && outrightFallback !== "external") {
			setChannel(outrightFallback)
		}
	}, [
		allowCash,
		allowExternal,
		altpaynetEnabled,
		paymongoEnabled,
		channel,
		setChannel,
		showBilling,
		showOutright,
		showWaiver,
	])

	React.useEffect(() => {
		if (!showCompanyPicker) return
		// Keep a freshly granted id while the companies query refreshes.
		if (billingCompanyId) return
		setBillingCompanyId(availableCompanies[0]?.id ?? null)
	}, [availableCompanies, billingCompanyId, setBillingCompanyId, showCompanyPicker])

	const billingHint = companiesLoading
		? "Loading billing companies…"
		: !canUseBilling
			? allowInlineGrant
				? "No company with a monthly retainer yet. Create one below, then send the quote."
				: "No company with a monthly retainer yet. Ask your firm admin to set up a billing arrangement."
			: allowInlineGrant
				? "Select the company whose monthly retainer covers this quote, or add another below."
				: "Select the company whose monthly retainer covers this quote."

	const selectedBillingCompany = availableCompanies.find(company => company.id === billingCompanyId)

	return (
		<fieldset className="space-y-3 rounded-lg border p-3" disabled={disabled}>
			<legend className="px-1 text-sm font-medium">
				{showOutright ? "How the client pays" : "How this ₱0 quote is recorded"}
			</legend>
			<RadioGroup
				value={showOutright ? channel : "waived"}
				onValueChange={value => setChannel(value as QuotePaymentChannel)}
				className="gap-2"
			>
				{showOutright ? (
					<>
						<label
							className={cn(
								"flex items-start gap-2 text-sm",
								!paymongoEnabled && "cursor-not-allowed opacity-60"
							)}
						>
							<RadioGroupItem
								value="paymongo"
								aria-label="Credit or debit card via PayMongo"
								className="mt-0.5"
								disabled={!paymongoEnabled}
							/>
							<PaymongoCardMethodLabel
								title="Credit / Debit Card (PayMongo)"
								subtitle={
									paymongoEnabled
										? "Client pays by Visa, Mastercard, or JCB on PayMongo Hosted Checkout."
										: "Temporarily unavailable — choose another payment method."
								}
							/>
						</label>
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
										The client pays the e-Snapped invoice; status updates when payment clears.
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
						{allowExternal ? (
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
						) : null}
					</>
				) : showWaiver ? (
					<label className="flex items-start gap-2 text-sm">
						<RadioGroupItem value="waived" aria-label="Waive notarial fee" className="mt-0.5" />
						<span>
							<span className="font-medium">Waive notarial fee</span>
							<span className="text-muted-foreground block text-xs">Nothing is collected.</span>
						</span>
					</label>
				) : null}
				{showBilling ? (
					<label className="flex items-start gap-2 text-sm">
						<RadioGroupItem
							value="billing_arrangement"
							aria-label={`Billing arrangement (paid outside ${brand.shortName})`}
							className="mt-0.5"
							disabled={companiesLoading}
						/>
						<span>
							<span className="font-medium">
								Billing arrangement (paid outside {brand.shortName})
							</span>
							<span className="text-muted-foreground block text-xs">{billingHint}</span>
						</span>
					</label>
				) : null}
			</RadioGroup>

			{showCompanyPicker ? (
				<div className="ml-6 space-y-2 border-l pl-3">
					<div className="space-y-1">
						<Label className="text-xs" htmlFor={`${idPrefix}-billing-company`}>
							Billing company
						</Label>
						<Select
							value={billingCompanyId ?? ""}
							onValueChange={value => setBillingCompanyId(String(value))}
						>
							<SelectTrigger
								id={`${idPrefix}-billing-company`}
								className="w-full min-w-0"
								aria-label="Billing company"
							>
								<span className="truncate text-left">
									{selectedBillingCompany
										? billingCompanySelectLabel(selectedBillingCompany)
										: "Select company"}
								</span>
							</SelectTrigger>
							<SelectContent>
								{availableCompanies.map(company => (
									<SelectItem key={company.id} value={company.id}>
										{billingCompanySelectLabel(company)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{showOutright ? (
						<p className="text-muted-foreground text-xs">{NOTARIAL_FEE_RETAINER_REMARK}</p>
					) : null}
					{canInlineGrant ? (
						<Button
							type="button"
							variant="link"
							size="sm"
							className="h-auto px-0 text-xs"
							onClick={() => setGrantFormOpen(open => !open)}
						>
							{grantFormOpen ? "Cancel adding retainer" : "Add company retainer"}
						</Button>
					) : null}
				</div>
			) : null}

			{showInlineGrantForm ? (
				<InlineGrantCompanyRetainerForm
					idPrefix={idPrefix}
					disabled={disabled}
					onCreated={accountId => {
						setBillingCompanyId(accountId)
						setGrantFormOpen(false)
					}}
				/>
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
