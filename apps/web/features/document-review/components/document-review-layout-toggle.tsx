"use client"

import { GridViewIcon, Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import type { DocumentReviewLayout } from "../lib/document-review-layout"

interface DocumentReviewLayoutToggleProps {
	layout: DocumentReviewLayout
	onChange: (layout: DocumentReviewLayout) => void
}

const LAYOUT_OPTIONS: { value: DocumentReviewLayout; label: string; icon: IconSvgElement }[] = [
	{ value: "list", label: "List view", icon: Menu01Icon },
	{ value: "grid", label: "Grid view", icon: GridViewIcon },
]

export function DocumentReviewLayoutToggle({ layout, onChange }: DocumentReviewLayoutToggleProps) {
	return (
		<div
			className="flex shrink-0 items-center gap-1.5"
			role="group"
			aria-label="Review list layout"
		>
			{LAYOUT_OPTIONS.map(option => {
				const active = layout === option.value
				return (
					<Button
						key={option.value}
						type="button"
						size="icon"
						variant="outline"
						className={cn(
							"size-10 rounded-xl",
							active
								? "border-primary bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary"
								: "text-muted-foreground"
						)}
						onClick={() => onChange(option.value)}
						aria-label={option.label}
						aria-pressed={active}
						title={option.label}
					>
						<HugeiconsIcon icon={option.icon} className="size-5" strokeWidth={1.8} />
					</Button>
				)
			})}
		</div>
	)
}
