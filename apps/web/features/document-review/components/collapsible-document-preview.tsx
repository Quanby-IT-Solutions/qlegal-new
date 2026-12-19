"use client"

import * as React from "react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

/**
 * Inline document preview that starts collapsed behind a compact header bar.
 * The whole header is one native button (Enter / Space toggle it) with aria-expanded.
 * The preview body only mounts while expanded, so a collapsed page stays short and
 * does not download the PDF until the user asks for it. Switching the selected file
 * swaps the body but keeps the user's expanded / collapsed choice.
 */
export function CollapsibleDocumentPreview({
	displayName,
	children,
	className,
}: {
	displayName: string
	children: React.ReactNode
	className?: string
}) {
	const [expanded, setExpanded] = React.useState(false)
	const bodyId = React.useId()
	const title = displayName.trim() || "Document"

	return (
		<div
			data-testid="collapsible-document-preview"
			className={cn("bg-card overflow-hidden rounded-lg border", className)}
		>
			<button
				type="button"
				aria-expanded={expanded}
				aria-controls={bodyId}
				onClick={() => setExpanded(value => !value)}
				className={cn(
					"hover:bg-muted/40 focus-visible:ring-ring flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset",
					expanded && "border-b"
				)}
			>
				<HugeiconsIcon
					icon={ArrowDown01Icon}
					strokeWidth={2}
					aria-hidden
					className={cn(
						"text-muted-foreground size-4 shrink-0 transition-transform duration-200",
						expanded && "rotate-180"
					)}
				/>
				<span className="min-w-0 flex-1">
					<span className="block text-sm font-semibold">Document preview</span>
					<span className="text-muted-foreground block truncate text-xs" title={title}>
						{title}
					</span>
				</span>
				<span className="text-primary shrink-0 text-sm font-medium">
					{expanded ? "Collapse preview" : "Expand preview"}
				</span>
			</button>
			<div id={bodyId} hidden={!expanded}>
				{expanded ? children : null}
			</div>
		</div>
	)
}
