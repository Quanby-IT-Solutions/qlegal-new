"use client"

import type { SigningMode } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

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
	notarizationType,
}: {
	idPrefix?: string
	value: SigningMode
	onChange: (next: SigningMode) => void
	disabled?: boolean
	notarizationType?: string
}) {
	const isJurat = notarizationType === "jurat"

	return (
		<div className="space-y-2">
			<p className="text-sm font-medium">{CLIENT_SIGNING_STATUS_HEADING}</p>
			<div className="grid gap-2 sm:grid-cols-2">
				{OPTIONS.map(option => {
					const selected = value === option.value
					const optionDisabled = disabled || (isJurat && option.value === "pre_signed")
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
