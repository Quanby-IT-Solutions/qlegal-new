"use client"

import * as React from "react"

import {
	EXTERNAL_PAYMENT_METHOD_LABELS,
	ExternalPaymentDetailsSchema,
	type ExternalPaymentDetails,
	type ExternalPaymentMethod,
} from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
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

/**
 * Read-only list of methods shown to the ENP — always lists every option that applies
 * for this quote type, even before GCash/Maya/bank details are filled in.
 * ENP does not select/lock a channel here — the client chooses later.
 */
export function EnpClientPaymentOptionsPreview({
	isConsultation,
	allowCash,
	paymongoAvailable = true,
}: {
	isConsultation: boolean
	/** Remote or in-person notarization — cash is offered to the client. */
	allowCash: boolean
	paymongoAvailable?: boolean
}) {
	const options: string[] = []
	if (isConsultation && paymongoAvailable) {
		options.push("Card or QR Ph (PayMongo)")
	}
	options.push("GCash, Maya, or bank transfer (set up details below)")
	if (allowCash) {
		options.push("Cash (pay you at the session)")
	}

	return (
		<div className="space-y-2 rounded-lg border p-3">
			<div>
				<p className="text-sm font-medium">Payment options the client can choose</p>
				<p className="text-muted-foreground text-xs">
					All of these are listed for the client when available. Fill in direct-payment details
					below so GCash / Maya / bank transfer works — you are not locking a method on send.
				</p>
			</div>
			<ul className="text-foreground list-inside list-disc text-sm">
				{options.map(label => (
					<li key={label}>{label}</li>
				))}
			</ul>
		</div>
	)
}

/**
 * ENP setup for GCash / Maya / bank details shown to the client.
 * Does not lock a payment channel — the client chooses later.
 */
export function useEnpExternalPaymentSetup({
	open,
	saved,
}: {
	open: boolean
	saved: ExternalPaymentDetails | null | undefined
}) {
	const savedKey = JSON.stringify(saved ?? null)
	const [draft, setDraft] = React.useState<ExternalPaymentDraft>(() => draftFromSaved(saved))
	const [errors, setErrors] = React.useState<DraftErrors>({})

	React.useEffect(() => {
		if (!open) return
		const parsed = JSON.parse(savedKey) as ExternalPaymentDetails | null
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

	/** Empty → skip. Partial/invalid → error. Complete → details to save. */
	const resolve = React.useCallback(():
		| { ok: true; externalPayment?: ExternalPaymentDetails }
		| { ok: false; message: string } => {
		const blank =
			!draft.accountName.trim() &&
			!draft.accountNumber.trim() &&
			!draft.bankName.trim() &&
			!draft.instructions.trim()
		if (blank) return { ok: true }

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
			return { ok: false, message: "Fix your GCash / Maya / bank details before sending." }
		}
		return { ok: true, externalPayment: parsed.data }
	}, [draft])

	return { draft, patchDraft, errors, resolve }
}

export type EnpExternalPaymentSetup = ReturnType<typeof useEnpExternalPaymentSetup>

function FieldError({ id, message }: { id: string; message?: string }) {
	return message ? (
		<p id={id} className="text-destructive text-xs">
			{message}
		</p>
	) : null
}

export function EnpExternalPaymentSetupFields({
	state,
	disabled,
	idPrefix = "enp-external-pay",
}: {
	state: EnpExternalPaymentSetup
	disabled?: boolean
	idPrefix?: string
}) {
	const { draft, patchDraft, errors } = state
	const isBank = draft.method === "bank_transfer"

	return (
		<div className="space-y-3 rounded-lg border p-3">
			<div>
				<p className="text-sm font-medium">Direct payment details (optional)</p>
				<p className="text-muted-foreground text-xs">
					If filled in, clients can choose GCash, Maya, or bank transfer. These are saved for your
					next quote — you are not choosing for the client.
				</p>
			</div>
			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<div className="space-y-1">
					<Label className="text-xs" htmlFor={`${idPrefix}-method`}>
						Payment method
					</Label>
					<Select
						value={draft.method}
						onValueChange={value => patchDraft({ method: value as ExternalPaymentMethod })}
						disabled={disabled}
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
							disabled={disabled}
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
						disabled={disabled}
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
						disabled={disabled}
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
						disabled={disabled}
						onChange={e => patchDraft({ instructions: e.target.value })}
					/>
				</div>
			</div>
		</div>
	)
}
