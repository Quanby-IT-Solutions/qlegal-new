"use client"

import { useEffect } from "react"

import type { SigningMode } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { useHideSendQuoteMobileHints } from "../lib/send-quote-mobile-hints"

import {
	CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS,
	CLIENT_JURAT_UNSIGNED_TITLE,
	JuratUnsignedReminder,
} from "./jurat-unsigned-reminder"

export const QUOTE_SIGNING_MODE_LABELS: Record<SigningMode, string> = {
	live: "Unsigned",
	pre_signed: "Signed",
}

export const CLIENT_SIGNING_STATUS_HEADING = "Client signing status"

export const CLIENT_SIGNING_STATUS_CONFIRM_LABEL =
	"I confirm that I have corrected and updated the Client Signing Status."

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
}: {
	idPrefix?: string
	value: SigningMode
	onChange: (next: SigningMode) => void
	disabled?: boolean
	/** When set (e.g. Jurat → live only), other modes are hidden. */
	allowedModes?: readonly SigningMode[]
	/** Jurats / unsigned-required document types: principal signs in front of the notary. */
	unsignedOnly?: boolean
}) {
	const hideHelpers = useHideSendQuoteMobileHints()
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
			{unsignedOnly ? (
				<JuratUnsignedReminder title={CLIENT_JURAT_UNSIGNED_TITLE}>
					{CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS}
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
							{hideHelpers ? null : (
								<span className="text-muted-foreground text-xs leading-snug">
									{option.description}
								</span>
							)}
						</button>
					)
				})}
			</div>
		</div>
	)
}
