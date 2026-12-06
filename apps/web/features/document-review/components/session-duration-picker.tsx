"use client"

import * as React from "react"
import { Clock01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	DEFAULT_REN_SESSION_DURATION_MINUTES,
	formatRenSessionDurationLabel,
	recommendedRenSessionDurationMinutes,
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
	REN_SESSION_DURATION_OPTIONS_MINUTES,
	REN_SESSION_LONGER_DURATION_DOC_THRESHOLD,
	type RenSessionDurationMinutes,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { useHideSendQuoteMobileHints } from "../lib/send-quote-mobile-hints"

interface SessionDurationPickerProps {
	value: RenSessionDurationMinutes
	onChange: (value: RenSessionDurationMinutes) => void
	/** Uploaded document count drives the 1–2 vs 3+ recommendation. */
	documentCount: number
	disabled?: boolean
	id?: string
	/**
	 * Create transaction page below md: a "Session duration" heading with an info button
	 * that toggles the recommendation upward, instead of the always-open alert.
	 */
	mobileCompact?: boolean
}

export function SessionDurationPicker({
	value,
	onChange,
	documentCount,
	disabled = false,
	id = "session-duration",
	mobileCompact = false,
}: SessionDurationPickerProps) {
	const hideHelpers = useHideSendQuoteMobileHints()
	const recommended = recommendedRenSessionDurationMinutes(documentCount)
	const recommendsLonger = documentCount >= REN_SESSION_LONGER_DURATION_DOC_THRESHOLD
	const [tipOpen, setTipOpen] = React.useState(false)

	return (
		<section className="space-y-3" aria-labelledby={`${id}-heading`}>
			<div
				className={cn(
					"flex items-start gap-3",
					mobileCompact && "max-md:relative max-md:items-center max-md:gap-1.5"
				)}
			>
				<div
					className={cn(
						"border-primary/20 bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
						mobileCompact && "max-md:hidden"
					)}
				>
					<HugeiconsIcon icon={Clock01Icon} strokeWidth={1.75} className="size-4" />
				</div>
				<div className="min-w-0">
					<h3
						id={`${id}-heading`}
						className={cn(
							"text-sm font-semibold tracking-tight",
							mobileCompact && "max-md:text-[15px]"
						)}
					>
						{mobileCompact ? (
							<>
								<span className="max-md:hidden">Choose Your Session Duration</span>
								<span className="md:hidden">Session duration</span>
							</>
						) : (
							"Choose Your Session Duration"
						)}
					</h3>
					{hideHelpers ? null : (
						<p
							className={cn(
								"text-muted-foreground mt-0.5 text-xs leading-relaxed",
								mobileCompact && "max-md:hidden"
							)}
						>
							Choose how long to book. You can extend during a live REN session for an extra fee.
						</p>
					)}
				</div>
				{mobileCompact && !hideHelpers ? (
					<>
						<button
							type="button"
							aria-label="Recommended session duration"
							aria-expanded={tipOpen}
							aria-controls={`${id}-tip`}
							onClick={() => setTipOpen(open => !open)}
							className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2 md:hidden"
						>
							<HugeiconsIcon
								icon={InformationCircleIcon}
								strokeWidth={1.75}
								className="size-[18px]"
							/>
						</button>
						{/* Opens upward so the documents sheet below never clips it. */}
						<div
							id={`${id}-tip`}
							role="tooltip"
							hidden={!tipOpen}
							className="bg-popover text-popover-foreground absolute inset-x-0 bottom-full z-10 mb-1 space-y-1.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed shadow-[0_8px_24px_-8px_rgb(0_0_0/0.28)] md:hidden"
						>
							<p className="text-[12.5px] font-semibold">Recommended Session Duration</p>
							<p className="text-muted-foreground">{REN_SESSION_DURATION_ADVISORY}</p>
							<p className="text-muted-foreground">{REN_SESSION_DURATION_ADVISORY_EXTENSION}</p>
						</div>
					</>
				) : null}
			</div>

			{hideHelpers ? null : (
			<Alert
				className={cn(
					"border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-amber-950 dark:text-amber-50",
					mobileCompact && "max-md:hidden"
				)}
				role="status"
			>
				<HugeiconsIcon
					icon={InformationCircleIcon}
					strokeWidth={1.75}
					className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300"
					aria-hidden
				/>
				<AlertTitle className="text-xs font-medium text-amber-950 dark:text-amber-50">
					Recommended Session Duration
				</AlertTitle>
				<AlertDescription className="space-y-1.5 text-xs leading-relaxed text-amber-950 dark:text-amber-50">
					<p>{REN_SESSION_DURATION_ADVISORY}</p>
					<p>{REN_SESSION_DURATION_ADVISORY_EXTENSION}</p>
				</AlertDescription>
			</Alert>
			)}

			{!hideHelpers && recommendsLonger && value === 30 ? (
				<p
					className={cn(
						"text-muted-foreground text-xs leading-relaxed",
						mobileCompact && "max-md:hidden"
					)}
					role="status"
				>
					You uploaded {documentCount} documents — a{" "}
					{formatRenSessionDurationLabel(recommended).toLowerCase()} or 2-hour session is
					recommended.
				</p>
			) : null}

			<div
				id={id}
				className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
				role="radiogroup"
				aria-label="Session duration"
			>
				{REN_SESSION_DURATION_OPTIONS_MINUTES.map(minutes => {
					const selected = value === minutes
					const isRecommended = recommendsLonger
						? minutes === 60 || minutes === 120
						: minutes === 30
					return (
						<Button
							key={minutes}
							type="button"
							role="radio"
							aria-checked={selected}
							variant={selected ? "default" : "outline"}
							size="sm"
							disabled={disabled}
							onClick={() => onChange(minutes)}
							className={cn(
								"h-auto min-h-11 min-w-0 flex-col gap-0.5 px-1 py-2 text-[11px] sm:h-8 sm:min-h-0 sm:min-w-28 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-0 sm:text-xs",
								!selected && isRecommended && "border-primary/40 ring-primary/20 ring-1",
								mobileCompact &&
									"max-md:min-h-10 max-md:flex-row max-md:rounded-[10px] max-md:text-[12.5px] max-md:font-semibold",
								mobileCompact &&
									(selected
										? "max-md:border-primary max-md:bg-primary/8 max-md:text-primary max-md:hover:bg-primary/8 max-md:border-[1.5px]"
										: "max-md:border-border max-md:ring-0")
							)}
						>
							{formatRenSessionDurationLabel(minutes)}
							{isRecommended && !selected ? (
								<span
									className={cn(
										"text-muted-foreground text-[10px] font-normal sm:ml-1",
										mobileCompact && "max-md:hidden"
									)}
								>
									(rec.)
								</span>
							) : null}
						</Button>
					)
				})}
			</div>

			{hideHelpers ? null : (
				<p
					className={cn(
						"text-muted-foreground text-xs leading-relaxed",
						mobileCompact && "max-md:hidden"
					)}
				>
					During an ongoing REN session you can request an extension of 30 minutes or 1 hour.
					Additional fees apply.
				</p>
			)}
		</section>
	)
}

export { DEFAULT_REN_SESSION_DURATION_MINUTES }
