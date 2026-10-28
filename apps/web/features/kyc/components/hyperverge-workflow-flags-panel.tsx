"use client"

import { cn } from "@/core/lib/utils"
import { mapHypervergeWorkflowFlagsForUser } from "@/features/kyc/lib/map-hyperverge-workflow-flag-for-user"

export interface HypervergeWorkflowFlagsPanelProps {
	flags: string[]
	className?: string
	compact?: boolean
}

export function HypervergeWorkflowFlagsPanel({
	flags,
	className,
	compact = false,
}: HypervergeWorkflowFlagsPanelProps) {
	const userFlags = mapHypervergeWorkflowFlagsForUser(flags)
	const textSize = compact ? "text-[0.625rem] sm:text-[0.6875rem]" : "text-[0.6875rem] sm:text-xs"

	return (
		<div
			className={cn(
				"bg-destructive/10 border-destructive/25 rounded-lg border px-3 py-2",
				className
			)}
			role="status"
			aria-live="polite"
		>
			{userFlags.length > 0 ? (
				userFlags.map(flag => (
					<p
						key={flag}
						className={cn("text-destructive font-montserrat leading-snug break-words", textSize)}
					>
						{flag}
					</p>
				))
			) : (
				<p className={cn("text-destructive font-montserrat leading-snug", textSize)}>
					We could not verify your identity with the photos provided. Retake clear photos of your ID
					and selfie, then try again.
				</p>
			)}
		</div>
	)
}
