"use client"

import * as React from "react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

/**
 * The face of a collapsed filter: "Type · REN ▾".
 *
 * Tinted once the filter narrows the list, so a notary can tell at a glance which of the
 * folded-away filters are doing something.
 */
export const DocumentReviewFilterTrigger = React.forwardRef<
	HTMLButtonElement,
	React.ComponentProps<"button"> & { label: string; value: string; active: boolean }
>(function DocumentReviewFilterTrigger({ label, value, active, className, ...props }, ref) {
	return (
		<button
			ref={ref}
			type="button"
			className={cn(
				"focus-visible:ring-ring/50 data-popup-open:ring-ring/30 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] data-popup-open:ring-[3px]",
				active
					? "border-primary/40 bg-primary/10 text-primary"
					: "border-border bg-card text-foreground hover:bg-muted",
				className
			)}
			{...props}
		>
			<span className={active ? "text-primary/70" : "text-muted-foreground"}>{label}</span>
			<span className="max-w-40 truncate">{value}</span>
			<HugeiconsIcon icon={ArrowDown01Icon} className="size-4 opacity-60" strokeWidth={2} />
		</button>
	)
})
