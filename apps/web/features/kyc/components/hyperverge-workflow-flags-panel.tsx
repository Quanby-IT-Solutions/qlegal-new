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
	const textSize = compact ? "text-[10px] sm:text-[11px]" : "text-[11px] sm:text-xs"

	return (
		<div
			className={cn("rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2", className)}
			role="status"
			aria-live="polite"
		>
			{userFlags.length > 0 ? (
				userFlags.map(flag => (
					<p
						key={flag}
						className={cn("font-montserrat leading-snug break-words text-red-100", textSize)}
					>
						{flag}
					</p>
				))
			) : (
				<p className={cn("font-montserrat leading-snug text-[#d8cdef]", textSize)}>
					We could not verify your identity with the photos provided. Retake clear photos of your ID
					and selfie, then try again.
				</p>
			)}
		</div>
	)
}
