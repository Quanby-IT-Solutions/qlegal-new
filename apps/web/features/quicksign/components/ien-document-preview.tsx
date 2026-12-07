"use client"

import * as React from "react"
import { Download04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	DocumentPreviewWithKycPanel,
	downloadFile,
} from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"

export function IenDocumentPreview({
	documentFileId,
	documentName,
	mobile = false,
	className,
}: {
	documentFileId: string | null | undefined
	documentName: string
	/** Mobile (< md) toolbar: page indicator and a Download PDF icon instead of the footer. */
	mobile?: boolean
	/** Overrides the default preview height (e.g. fill a bottom sheet). */
	className?: string
}) {
	const previewRef = React.useRef<HTMLDivElement>(null)
	const [nearViewport, setNearViewport] = React.useState(false)
	const [visiblePage, setVisiblePage] = React.useState<{ page: number; count: number } | null>(null)

	React.useEffect(() => {
		const element = previewRef.current
		if (!documentFileId) return
		if (!element || typeof IntersectionObserver === "undefined") {
			setNearViewport(true)
			return
		}
		const observer = new IntersectionObserver(
			entries => setNearViewport(Boolean(entries[0]?.isIntersecting)),
			{ rootMargin: "160px 0px" }
		)
		observer.observe(element)
		return () => observer.disconnect()
	}, [documentFileId])

	if (!documentFileId) {
		return (
			<div
				className={cn(
					"bg-muted/20 text-muted-foreground flex h-[min(72vh,820px)] min-h-[28rem] items-center justify-center rounded-2xl border px-6 text-center text-sm",
					className
				)}
			>
				The document preview is not available yet.
			</div>
		)
	}

	return (
		<div
			ref={previewRef}
			className={cn(
				"bg-background relative flex h-[min(72vh,820px)] min-h-[28rem] min-w-0 flex-col overflow-hidden rounded-2xl border",
				className
			)}
		>
			{mobile ? (
				<div className="border-border flex shrink-0 items-center justify-between gap-3 border-b py-1.5 pr-1.5 pl-4">
					<p className="text-sm font-medium">Document preview</p>
					<div className="flex shrink-0 items-center gap-1">
						{visiblePage ? (
							<span
								className="text-sm font-semibold tabular-nums"
								aria-label={`Page ${visiblePage.page} of ${visiblePage.count}`}
							>
								{visiblePage.page} / {visiblePage.count}
							</span>
						) : null}
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="size-10"
							aria-label="Download PDF"
							title="Download PDF"
							onClick={() => {
								downloadFile(documentFileId, documentName).catch((e: unknown) =>
									toast.error(e instanceof Error ? e.message : "Could not download document")
								)
							}}
						>
							<HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" />
						</Button>
					</div>
				</div>
			) : (
				<div className="border-border flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5">
					<div className="min-w-0">
						<p className="truncate text-xs font-medium" title={documentName}>
							{documentName}
						</p>
						<p className="text-muted-foreground text-[0.6875rem]">Document preview</p>
					</div>
				</div>
			)}
			<DocumentPreviewWithKycPanel
				fileObjectId={documentFileId}
				displayName={documentName}
				viewerHash="#view=FitH"
				active={nearViewport}
				className="min-h-0 flex-1"
				hideDownloadFooter={mobile}
				onVisiblePageChange={mobile ? (page, count) => setVisiblePage({ page, count }) : undefined}
			/>
			{!nearViewport ? (
				<div className="text-muted-foreground pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs">
					Document preview loads when this item is in view.
				</div>
			) : null}
		</div>
	)
}
