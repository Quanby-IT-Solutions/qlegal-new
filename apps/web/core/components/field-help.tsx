"use client"

import * as React from "react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"

/**
 * The circle "i" help button. It is a Popover, not a Tooltip: a tooltip is hover/focus driven, so
 * on a phone a tap never reliably opened it. A popover opens on tap or click (and Enter/Space for
 * keyboard users), closes on an outside tap or Escape, and still opens on mouse hover on desktop.
 * Every "i" button in the app should go through this so touch and desktop behave the same.
 */
export function InfoHelp({
	label,
	children,
	className,
	contentClassName,
	side = "top",
}: {
	/** Accessible name of the button, e.g. "About sending this quote". */
	label: string
	children: React.ReactNode
	/** Overrides the default button box (size, position). */
	className?: string
	contentClassName?: string
	side?: "top" | "bottom" | "left" | "right"
}) {
	return (
		<Popover>
			<PopoverTrigger
				openOnHover
				delay={150}
				closeDelay={100}
				aria-label={label}
				data-slot="info-help"
				className={cn(
					"text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2",
					className
				)}
			>
				<HugeiconsIcon icon={InformationCircleIcon} className="size-4" aria-hidden />
			</PopoverTrigger>
			<PopoverContent
				side={side}
				className={cn(
					"w-auto max-w-[min(20rem,calc(100vw-2rem))] p-3 text-sm leading-relaxed",
					contentClassName
				)}
			>
				{children}
			</PopoverContent>
		</Popover>
	)
}

export function FieldHelp({ label, children }: { label: string; children: React.ReactNode }) {
	return <InfoHelp label={label}>{children}</InfoHelp>
}
