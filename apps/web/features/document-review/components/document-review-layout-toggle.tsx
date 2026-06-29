"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import type { DocumentReviewLayout } from "../lib/document-review-layout"

function ListLayoutIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			className={cn("size-4", className)}
			aria-hidden
		>
			<path d="M4 6h16M4 12h16M4 18h16" />
		</svg>
	)
}

function GridLayoutIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			className={cn("size-4", className)}
			aria-hidden
		>
			<rect x="3" y="3" width="7" height="7" rx="1" />
			<rect x="14" y="3" width="7" height="7" rx="1" />
			<rect x="3" y="14" width="7" height="7" rx="1" />
			<rect x="14" y="14" width="7" height="7" rx="1" />
		</svg>
	)
}

interface DocumentReviewLayoutToggleProps {
	layout: DocumentReviewLayout
	onChange: (layout: DocumentReviewLayout) => void
}

export function DocumentReviewLayoutToggle({ layout, onChange }: DocumentReviewLayoutToggleProps) {
	return (
		<div
			className="border-input bg-muted/30 flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5"
			role="group"
			aria-label="Review list layout"
		>
			<Button
				type="button"
				size="icon-sm"
				variant={layout === "list" ? "secondary" : "ghost"}
				className="size-8"
				onClick={() => onChange("list")}
				aria-label="List view"
				aria-pressed={layout === "list"}
				title="List view"
			>
				<ListLayoutIcon />
			</Button>
			<Button
				type="button"
				size="icon-sm"
				variant={layout === "grid" ? "secondary" : "ghost"}
				className="size-8"
				onClick={() => onChange("grid")}
				aria-label="Grid view"
				aria-pressed={layout === "grid"}
				title="Grid view"
			>
				<GridLayoutIcon />
			</Button>
		</div>
	)
}
