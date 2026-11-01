"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	formatQuotePaymentWindow,
	QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES,
	QUOTE_PAYMENT_WINDOW_MINUTES,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useSetQuotePaymentDeadlineMutation } from "@/features/appointments/api/appointments.hooks"

import {
	formatQuoteDeadline,
	formatQuoteDeadlineRemaining,
	quoteDeadlineMinutes,
	type QuoteDeadlineUnit,
} from "../lib/quote-payment-deadline"

const UNITS: { value: QuoteDeadlineUnit; label: string }[] = [
	{ value: "minutes", label: "Minutes" },
	{ value: "hours", label: "Hours" },
	{ value: "days", label: "Days" },
]

interface QuotePaymentDeadlineControlProps {
	appointmentId: string
	quoteExpiresAt?: string | null
	align?: "start" | "end"
	/** Sit the action beside a status label instead of stacking a full-width block. */
	inline?: boolean
}

export function QuotePaymentDeadlineControl({
	appointmentId,
	quoteExpiresAt,
	align = "start",
	inline = false,
}: QuotePaymentDeadlineControlProps) {
	const setDeadline = useSetQuotePaymentDeadlineMutation()
	const [open, setOpen] = React.useState(false)
	const [preset, setPreset] = React.useState<number | null>(QUOTE_PAYMENT_WINDOW_MINUTES)
	const [customAmount, setCustomAmount] = React.useState("45")
	const [unit, setUnit] = React.useState<QuoteDeadlineUnit>("minutes")
	const [useCustom, setUseCustom] = React.useState(false)
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	const expiresAtMs = quoteExpiresAt ? new Date(quoteExpiresAt).getTime() : Number.NaN
	const hasDeadline = Number.isFinite(expiresAtMs)
	const secondsLeft = hasDeadline ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000)) : 0

	React.useEffect(() => {
		if (!hasDeadline) return
		const interval = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(interval)
	}, [hasDeadline])

	const customMinutes = quoteDeadlineMinutes(Number(customAmount), unit)
	const durationMinutes = useCustom ? customMinutes : preset
	const windowLabel =
		typeof durationMinutes === "number" ? formatQuotePaymentWindow(durationMinutes) : null

	function startDeadline() {
		if (typeof durationMinutes !== "number") return
		setDeadline.mutate(
			{ id: appointmentId, durationMinutes },
			{
				onSuccess: () => {
					setOpen(false)
					toast.success(
						hasDeadline
							? `Deadline updated. The client has ${formatQuotePaymentWindow(durationMinutes)} from now.`
							: `Payment notice sent. The client has ${formatQuotePaymentWindow(durationMinutes)} to pay.`
					)
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not set the payment deadline"))
				},
			}
		)
	}

	const deadlineNote = hasDeadline ? (
		<p className="text-muted-foreground text-xs">
			Pay by {formatQuoteDeadline(quoteExpiresAt as string)}
			{secondsLeft > 0 ? ` · ${formatQuoteDeadlineRemaining(secondsLeft)} left` : " · time is up"}
		</p>
	) : inline ? null : (
		<p className="text-muted-foreground text-xs">No payment deadline yet. The quote stays open.</p>
	)

	return (
		<div
			className={cn(
				"flex w-fit max-w-full gap-1.5",
				inline ? "flex-wrap items-center" : "flex-col items-start",
				align === "end" && (inline ? "justify-end" : "items-end")
			)}
		>
			{deadlineNote}
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					render={
						<Button
							type="button"
							size="sm"
							variant={hasDeadline ? "outline" : "default"}
							className="w-fit"
						/>
					}
				>
					{hasDeadline ? "Change deadline" : "Send payment notice"}
				</PopoverTrigger>
				<PopoverContent align={align} className="w-80 gap-3 p-3">
					<div className="space-y-1">
						<p className="font-medium">Payment window</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							The client is emailed when you start this. The quote is cancelled if it is still
							unpaid when the time runs out.
							{hasDeadline ? " A new window replaces the current one and starts from now." : null}
						</p>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES.map(minutes => (
							<Button
								key={minutes}
								type="button"
								size="sm"
								variant={!useCustom && preset === minutes ? "secondary" : "outline"}
								onClick={() => {
									setUseCustom(false)
									setPreset(minutes)
								}}
							>
								{formatQuotePaymentWindow(minutes)}
							</Button>
						))}
					</div>
					<div className="space-y-1.5">
						<p className="text-muted-foreground text-xs font-medium">Custom</p>
						<div className="flex gap-1.5">
							<Input
								type="number"
								inputMode="numeric"
								min={1}
								step={1}
								value={customAmount}
								aria-label="Custom payment window"
								className="h-7 w-20"
								onChange={event => {
									setCustomAmount(event.target.value)
									setUseCustom(true)
								}}
								onFocus={() => setUseCustom(true)}
							/>
							<div className="flex flex-1 gap-1">
								{UNITS.map(option => (
									<Button
										key={option.value}
										type="button"
										size="sm"
										variant={useCustom && unit === option.value ? "secondary" : "outline"}
										className="flex-1 px-1.5"
										onClick={() => {
											setUnit(option.value)
											setUseCustom(true)
										}}
									>
										{option.label}
									</Button>
								))}
							</div>
						</div>
						{useCustom && customMinutes === null ? (
							<p className="text-destructive text-xs">Use 15 minutes up to 7 days.</p>
						) : null}
					</div>
					<Button
						type="button"
						size="sm"
						className="w-full"
						disabled={durationMinutes === null || setDeadline.isPending}
						onClick={startDeadline}
					>
						{setDeadline.isPending
							? "Saving…"
							: hasDeadline
								? `Update deadline${windowLabel ? ` · ${windowLabel}` : ""}`
								: `Send notice${windowLabel ? ` · ${windowLabel}` : ""}`}
					</Button>
				</PopoverContent>
			</Popover>
		</div>
	)
}
