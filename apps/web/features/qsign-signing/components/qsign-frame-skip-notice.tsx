"use client"

import type { FrameSkip } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

/**
 * QUA-630. The notarial frame (header, seal card, "Page X of N") is left off a page that
 * has no free margin for it, never moved or shrunk over content. This tells the ENP which
 * pages and why, in the plot screen and the preview, before they seal.
 */
export function QsignFrameSkipNotice({
	skips,
	className,
}: {
	skips: readonly FrameSkip[]
	className?: string
}) {
	if (skips.length === 0) return null
	const pages = new Set(skips.map(skip => skip.pageNumber)).size
	return (
		<div
			role="status"
			data-testid="qsign-frame-skip-notice"
			className={cn(
				"shrink-0 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100",
				className
			)}
		>
			<p className="font-medium">
				{pages === 1
					? "1 page will not get its full notarial frame."
					: `${pages} pages will not get their full notarial frame.`}
			</p>
			<p className="mt-0.5 text-xs opacity-90">
				The frame is not moved over your content. Re-export the document with a clear margin on
				those pages if you need it there.
			</p>
			<ul className="mt-1 list-disc space-y-0.5 pl-5">
				{skips.map(skip => (
					<li key={`${skip.pageNumber}-${skip.part}`}>{skip.message}</li>
				))}
			</ul>
		</div>
	)
}
