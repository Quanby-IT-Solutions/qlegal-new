"use client"

import * as React from "react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"

export function FieldHelp({ label, children }: { label: string; children: React.ReactNode }) {
	const [open, setOpen] = React.useState(false)
	return (
		<TooltipProvider delay={150}>
			<Tooltip open={open} onOpenChange={setOpen}>
				<TooltipTrigger
					render={
						<button
							type="button"
							aria-label={label}
							aria-expanded={open}
							onClick={() => setOpen(value => !value)}
							className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring inline-flex size-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-2"
						/>
					}
				>
					<HugeiconsIcon icon={InformationCircleIcon} className="size-4" />
				</TooltipTrigger>
				<TooltipContent className="max-w-[min(20rem,calc(100vw-2rem))] text-sm leading-relaxed">
					{children}
				</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	)
}
