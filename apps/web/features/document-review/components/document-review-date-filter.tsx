"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import {
	DOCUMENT_REVIEW_DATE_FILTERS,
	type DocumentReviewDateFilter,
} from "../lib/document-review-date-filter"

interface DocumentReviewDateFilterBarProps {
	value: DocumentReviewDateFilter
	onChange: (value: DocumentReviewDateFilter) => void
	className?: string
}

export function DocumentReviewDateFilterBar({
	value,
	onChange,
	className,
}: DocumentReviewDateFilterBarProps) {
	return (
		<div className={cn("flex flex-wrap items-center gap-2", className)}>
			<span className="text-muted-foreground text-xs font-medium">Uploaded</span>
			<div className="flex flex-wrap gap-1">
				{DOCUMENT_REVIEW_DATE_FILTERS.map(option => (
					<Button
						key={option.key}
						type="button"
						size="sm"
						variant={value === option.key ? "secondary" : "ghost"}
						className="h-7 px-2.5 text-xs"
						onClick={() => onChange(option.key)}
					>
						{option.label}
					</Button>
				))}
			</div>
		</div>
	)
}
