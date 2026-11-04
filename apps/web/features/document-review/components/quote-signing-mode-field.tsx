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
	"I Confirm that I have corrected the Client Signing Status"

export const CLIENT_SIGNING_STATUS_INSTRUCTIONS_TITLE = "Client Signing Status – Instructions"

export const CLIENT_SIGNING_STATUS_INSTRUCTIONS = [
	"The Electronic Notary Public (ENP) will review your signing status and verify whether the selected document type is correct. If a correction is needed, the ENP will update the document type accordingly.",
	"Once your payment is confirmed, the ENP may upload the corrected document for your review and signature. After signing, the document can proceed to notarization.",
] as const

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
	allowedModes,
	unsignedOnly = false,
	showInstructions = true,
}: {
	idPrefix?: string
	value: SigningMode
	onChange: (next: SigningMode) => void
	disabled?: boolean
	/** When set (e.g. Jurat → live only), other modes are hidden. */
	allowedModes?: readonly SigningMode[]
	/** Jurats / unsigned-required document types: principal signs in front of the notary. */
	unsignedOnly?: boolean
	showInstructions?: boolean
}) {
	const modes = allowedModes?.length ? new Set(allowedModes) : null
	const liveOnly = unsignedOnly || (modes !== null && !modes.has("pre_signed") && modes.has("live"))
	const visibleOptions = OPTIONS.filter(option => {
		if (liveOnly) return option.value === "live"
		return modes ? modes.has(option.value) : true
	})

	useEffect(() => {
		if (liveOnly && value !== "live") onChange("live")
	}, [liveOnly, onChange, value])

	return (
		<div className="space-y-2">
			<p className="text-sm font-medium">{CLIENT_SIGNING_STATUS_HEADING}</p>
			{showInstructions ? (
				<div className="bg-muted/40 space-y-1.5 rounded-lg border px-3 py-2.5">
					<p className="text-sm font-medium">{CLIENT_SIGNING_STATUS_INSTRUCTIONS_TITLE}</p>
					{CLIENT_SIGNING_STATUS_INSTRUCTIONS.map(paragraph => (
						<p key={paragraph.slice(0, 32)} className="text-muted-foreground text-xs leading-relaxed">
							{paragraph}
						</p>
					))}
				</div>
			) : null}
			{unsignedOnly ? (
				<JuratUnsignedReminder title="This document must be unsigned">
					The selected document type is a jurat. It cannot be pre-signed. The principal signs it in
					front of the notary during the session.
				</JuratUnsignedReminder>
			) : null}
			<div className={cn("grid gap-2", liveOnly ? "grid-cols-1" : "sm:grid-cols-2")}>
				{visibleOptions.map(option => {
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
