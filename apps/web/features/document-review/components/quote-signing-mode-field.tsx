"use client"

import { useEffect } from "react"

import type { SigningMode } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { JuratUnsignedReminder } from "./jurat-unsigned-reminder"

export const QUOTE_SIGNING_MODE_LABELS: Record<SigningMode, string> = {
	live: "Unsigned",
	pre_signed: "Signed",
}

export const CLIENT_SIGNING_STATUS_HEADING = "Client signing status"

export const CLIENT_SIGNING_STATUS_CONFIRM_LABEL =
	"I confirm this client signing status is correct."

const OPTIONS: { value: SigningMode; label: string; description: string }[] = [
	{
		value: "live",
		label: QUOTE_SIGNING_MODE_LABELS.live,
		description: "Principal signs during the session.",
	},
	{
		value: "pre_signed",
		label: QUOTE_SIGNING_MODE_LABELS.pre_signed,
		description: "Signature already affixed before this session.",
	},
]

export function QuoteSigningModeField({
	idPrefix = "quote-signing",
	value,
	onChange,
	disabled,
	unsignedOnly = false,
}: {
	idPrefix?: string
	value: SigningMode
	onChange: (next: SigningMode) => void
	disabled?: boolean
	/** Jurats require the principal to sign in front of the notary. */
	unsignedOnly?: boolean
}) {
	const options = unsignedOnly ? OPTIONS.filter(option => option.value === "live") : OPTIONS

	useEffect(() => {
		if (unsignedOnly && value !== "live") onChange("live")
	}, [onChange, unsignedOnly, value])

	return (
		<div className="space-y-2">
			<p className="text-sm font-medium">{CLIENT_SIGNING_STATUS_HEADING}</p>
			{unsignedOnly ? (
				<JuratUnsignedReminder title="This document must be unsigned">
					The selected document type is a jurat. It cannot be pre-signed. The principal signs it in
					front of the notary during the session.
				</JuratUnsignedReminder>
			) : null}
			<div className={cn("grid gap-2", unsignedOnly ? "grid-cols-1" : "sm:grid-cols-2")}>
				{options.map(option => {
					const selected = value === option.value
					const optionDisabled = disabled
					return (
						<button
							key={option.value}
							id={`${idPrefix}-${option.value}`}
							type="button"
							disabled={optionDisabled}
							aria-pressed={selected}
							aria-disabled={optionDisabled}
							onClick={() => onChange(option.value)}
							className={cn(
								"hover:bg-muted/50 flex w-full flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50",
								selected
									? "border-primary bg-primary/5 ring-primary/25 ring-1"
									: "border-border/80 bg-background"
							)}
						>
							<span className="text-sm font-medium">{option.label}</span>
							<span className="text-muted-foreground text-xs leading-snug">
								{option.description}
							</span>
						</button>
					)
				})}
			</div>
		</div>
	)
}
