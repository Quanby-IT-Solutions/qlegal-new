"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	formatQuotePaymentCountdown,
	formatQuotePaymentWindow,
	QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES,
	QUOTE_PAYMENT_WINDOW_MINUTES,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/core/components/ui/sheet"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useSetQuotePaymentDeadlineMutation } from "@/features/appointments/api/appointments.hooks"

import {
	formatQuoteDeadline,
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
	/**
	 * `sheet`: phones. Only the trigger renders (e.g. in a pinned footer) and the payment
	 * window opens as a bottom sheet instead of a popover. Same choices and mutation.
	 */
	presentation?: "popover" | "sheet"
	/** `sheet` only: classes for the trigger button. */
	triggerClassName?: string
}

export function QuotePaymentDeadlineControl({
	appointmentId,
	quoteExpiresAt,
	align = "start",
	inline = false,
	presentation = "popover",
	triggerClassName,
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
			{secondsLeft > 0 ? ` · ${formatQuotePaymentCountdown(secondsLeft)} left` : " · time is up"}
		</p>
	) : inline ? null : (
		<p className="text-muted-foreground text-xs">No payment deadline yet. The quote stays open.</p>
	)

	const windowIntro = (
		<>
			The client is emailed when you start this. The quote is cancelled if it is still unpaid when
			the time runs out.
			{hasDeadline ? " A new window replaces the current one and starts from now." : null}
		</>
	)
	const touch = presentation === "sheet"
	const windowControls = (
		<>
			<div className="flex flex-wrap gap-1.5">
				{QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES.map(minutes => (
					<Button
						key={minutes}
						type="button"
						size="sm"
						variant={!useCustom && preset === minutes ? "secondary" : "outline"}
						className={touch ? "h-11 px-3.5 text-sm" : undefined}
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
						className={touch ? "h-11 w-24 text-base" : "h-7 w-20"}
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
								className={cn("flex-1 px-1.5", touch && "h-11 text-sm")}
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
				className={cn("w-full", touch && "h-12 rounded-xl text-base font-semibold")}
				disabled={durationMinutes === null || setDeadline.isPending}
				onClick={startDeadline}
			>
				{setDeadline.isPending
					? "Saving…"
					: hasDeadline
						? `Update deadline${windowLabel ? ` · ${windowLabel}` : ""}`
						: `Send notice${windowLabel ? ` · ${windowLabel}` : ""}`}
			</Button>
		</>
	)
	const triggerLabel = hasDeadline ? "Change deadline" : "Send payment notice"

	if (presentation === "sheet") {
		return (
			<>
				<Button
					type="button"
					variant={hasDeadline ? "outline" : "default"}
					aria-haspopup="dialog"
					className={triggerClassName}
					onClick={() => setOpen(true)}
				>
					{triggerLabel}
				</Button>
				<Sheet open={open} onOpenChange={setOpen}>
					<SheetContent
						side="bottom"
						showCloseButton={false}
						data-testid="payment-window-sheet"
						className="bg-card text-card-foreground gap-0 rounded-t-[20px] border-t-0 p-0 shadow-[0_-8px_28px_rgb(0_0_0/0.25)] data-[side=bottom]:max-h-[85lvh]"
					>
						<div aria-hidden="true" className="flex h-6 shrink-0 items-center justify-center pt-2">
							<span className="bg-muted-foreground/80 h-1.5 w-10 rounded-full" />
						</div>
						<div className="flex shrink-0 items-center justify-between gap-2 pt-0.5 pr-2 pb-1 pl-5">
							<SheetTitle className="text-base font-bold">Payment window</SheetTitle>
							<button
								type="button"
								aria-label="Close"
								onClick={() => setOpen(false)}
								className="text-muted-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-lg text-xl leading-none outline-none focus-visible:ring-2"
							>
								<span aria-hidden>×</span>
							</button>
						</div>
						<div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
							<SheetDescription className="text-muted-foreground text-[13px] leading-relaxed">
								{windowIntro}
							</SheetDescription>
							{hasDeadline ? deadlineNote : null}
							{windowControls}
						</div>
					</SheetContent>
				</Sheet>
			</>
		)
	}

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
					{triggerLabel}
				</PopoverTrigger>
				<PopoverContent align={align} className="w-80 gap-3 p-3">
					<div className="space-y-1">
						<p className="font-medium">Payment window</p>
						<p className="text-muted-foreground text-xs leading-relaxed">{windowIntro}</p>
					</div>
					{windowControls}
				</PopoverContent>
			</Popover>
		</div>
	)
}
