"use client"

import * as React from "react"

import {
	CLIENT_BILLING_INELIGIBLE_REASON_LABELS,
	EXTERNAL_PAYMENT_METHOD_LABELS,
	ExternalPaymentDetailsSchema,
	type ClientBillingEligibility,
	type ExternalPaymentDetails,
	type ExternalPaymentMethod,
	type QuotePaymentChannel,
} from "@repo/contracts"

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
	| { paymentChannel: "billing_arrangement" }

/**
 * Draft state for the send-quote payment picker. Re-seeds from the ENP's last-used
 * external details each time the dialog opens; defaults to external when they exist.
 */
export function useQuotePaymentChannelDraft({
	open,
	saved,
}: {
	open: boolean
	saved: ExternalPaymentDetails | null | undefined
}) {
	const savedKey = JSON.stringify(saved ?? null)
	const [channel, setChannel] = React.useState<QuotePaymentChannel>("altpaynet")
	const [draft, setDraft] = React.useState<ExternalPaymentDraft>(() => draftFromSaved(saved))
	const [errors, setErrors] = React.useState<DraftErrors>({})

	React.useEffect(() => {
		if (!open) return
		const parsed = JSON.parse(savedKey) as ExternalPaymentDetails | null
		setChannel(parsed ? "external" : "altpaynet")
		setDraft(draftFromSaved(parsed))
		setErrors({})
	}, [open, savedKey])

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
		if (channel === "billing_arrangement") return { paymentChannel: "billing_arrangement" }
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

	return { channel, setChannel, draft, patchDraft, errors, resolve }
}

export type QuotePaymentChannelDraft = ReturnType<typeof useQuotePaymentChannelDraft>

function FieldError({ id, message }: { id: string; message?: string }) {
	return message ? (
		<p id={id} className="text-destructive text-xs">
			{message}
		</p>
	) : null
}

export function QuotePaymentChannelFields({
	state,
	disabled,
	idPrefix = "quote-payment",
	eligibility,
}: {
	state: QuotePaymentChannelDraft
	disabled?: boolean
	idPrefix?: string
	/** Billing arrangement eligibility for this client; omit to hide the option. */
	eligibility?: ClientBillingEligibility | null
}) {
	const { channel, setChannel, draft, patchDraft, errors } = state
	const isBank = draft.method === "bank_transfer"
	const showBilling = eligibility !== undefined
	const billingEligible = Boolean(eligibility?.eligible)
	const billingHint = billingEligible
		? `Added to the client's account and billed on their monthly statement (due ${eligibility?.account?.termsDays ?? 30} days after issue).`
		: eligibility?.reason
			? `${CLIENT_BILLING_INELIGIBLE_REASON_LABELS[eligibility.reason]}.`
			: "Checking the client's billing account..."

	const billingRuledOut = Boolean(eligibility && !eligibility.eligible)
	React.useEffect(() => {
		if (channel === "billing_arrangement" && billingRuledOut) setChannel("altpaynet")
	}, [billingRuledOut, channel, setChannel])

	return (
		<fieldset className="space-y-3 rounded-lg border p-3" disabled={disabled}>
			<legend className="px-1 text-sm font-medium">How will the client pay?</legend>
			<RadioGroup
				value={channel}
				onValueChange={value => setChannel(value as QuotePaymentChannel)}
				className="gap-2"
			>
				<label className="flex items-start gap-2 text-sm">
					<RadioGroupItem value="altpaynet" aria-label="AltPayNet e-invoice" className="mt-0.5" />
					<span>
						<span className="font-medium">AltPayNet e-invoice</span>
						<span className="text-muted-foreground block text-xs">
							The client gets an e-Snapped invoice and payment is confirmed automatically.
						</span>
					</span>
				</label>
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
				{showBilling ? (
					<label
						className={`flex items-start gap-2 text-sm ${billingEligible ? "" : "opacity-60"}`}
					>
						<RadioGroupItem
							value="billing_arrangement"
							aria-label="Billing arrangement (bill to client's account)"
							className="mt-0.5"
							disabled={!billingEligible}
						/>
						<span>
							<span className="font-medium">Billing arrangement (bill to client&apos;s account)</span>
							<span className="text-muted-foreground block text-xs">{billingHint}</span>
						</span>
					</label>
				) : null}
			</RadioGroup>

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
