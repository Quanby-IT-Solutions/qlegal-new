"use client"

import { Label } from "@/core/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

export function NotarialFieldLabel({
	htmlFor,
	label,
	sample,
	required = false,
}: {
	htmlFor: string
	label: string
	sample: string
	/** Marks a field the form will refuse to save without. */
	required?: boolean
}) {
	return (
		<div className="flex items-center gap-1.5">
			<Label htmlFor={htmlFor}>
				{label}
				{required ? (
					<span className="text-destructive" aria-label="required">
						*
					</span>
				) : null}
			</Label>
			<Tooltip>
				<TooltipTrigger
					render={
						<button
							type="button"
							className="text-muted-foreground hover:text-foreground inline-flex size-4 shrink-0 items-center justify-center rounded-full border text-[0.625rem] leading-none font-semibold"
							aria-label={`Example for ${label}`}
						>
							?
						</button>
					}
				/>
				<TooltipContent className="max-w-xs text-left">
					<span className="text-background/80 block text-[0.625rem] font-medium tracking-wide uppercase">
						Example
					</span>
					{sample}
				</TooltipContent>
			</Tooltip>
		</div>
	)
}
