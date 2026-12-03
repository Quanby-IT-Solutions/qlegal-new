"use client"

import * as React from "react"
import { Cancel01Icon, Download04Icon, ZoomInAreaIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { createPortal } from "react-dom"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	DocumentPreviewWithKycPanel,
	downloadFile,
} from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"

/**
 * Full-screen document viewer for phones: close, file name, page counter, download, and
 * the browser's own pinch-to-zoom over the scrollable pages.
 */
export function MobileFullscreenDocumentViewer({
	open,
	onOpenChange,
	fileObjectId,
	displayName,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	fileObjectId: string
	displayName: string
}) {
	const [page, setPage] = React.useState(1)
	const [pageCount, setPageCount] = React.useState<number | null>(null)
	const [downloading, setDownloading] = React.useState(false)
	const closeRef = React.useRef<HTMLButtonElement>(null)
	const title = displayName.trim() || "Document"

	React.useEffect(() => {
		if (!open) return
		setPage(1)
		const previousOverflow = document.body.style.overflow
		document.body.style.overflow = "hidden"
		closeRef.current?.focus()
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onOpenChange(false)
		}
		window.addEventListener("keydown", onKeyDown)
		return () => {
			document.body.style.overflow = previousOverflow
			window.removeEventListener("keydown", onKeyDown)
		}
	}, [open, onOpenChange])

	const handleVisiblePageChange = React.useCallback((current: number, total: number) => {
		setPage(current)
		setPageCount(total)
	}, [])

	async function handleDownload() {
		setDownloading(true)
		try {
			await downloadFile(fileObjectId, title)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not download document")
		} finally {
			setDownloading(false)
		}
	}

	if (!open || typeof document === "undefined") return null

	const pageLabel = pageCount ? `${page} / ${pageCount}` : null

	return createPortal(
		<div
			role="dialog"
			aria-modal="true"
			aria-label={`Preview of ${title}`}
			className="bg-muted fixed inset-0 z-[60] flex flex-col"
		>
			<header className="bg-background flex shrink-0 items-center gap-2 border-b px-2 pt-[env(safe-area-inset-top)]">
				<Button
					ref={closeRef}
					type="button"
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Close preview"
					onClick={() => onOpenChange(false)}
				>
					<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" />
				</Button>
				<div className="min-w-0 flex-1 py-2 text-center">
					<p className="truncate text-base font-semibold" title={title}>
						{title}
					</p>
					{pageLabel ? (
						<p className="text-muted-foreground text-xs" aria-live="polite">
							{pageLabel}
						</p>
					) : null}
				</div>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Download PDF"
					disabled={downloading}
					onClick={() => void handleDownload()}
				>
					<HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" />
				</Button>
			</header>
			<div className="relative flex min-h-0 flex-1 flex-col">
				<DocumentPreviewWithKycPanel
					fileObjectId={fileObjectId}
					displayName={title}
					hideDownloadFooter
					onVisiblePageChange={handleVisiblePageChange}
					className="min-h-0 flex-1"
				/>
				<div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
					{pageLabel ? (
						<span className="bg-foreground/80 text-background rounded-full px-3 py-1 text-xs font-semibold">
							{pageLabel}
						</span>
					) : (
						<span />
					)}
					<span className="bg-background/90 text-muted-foreground flex items-center gap-1.5 rounded-full px-3 py-1 text-xs">
						<HugeiconsIcon icon={ZoomInAreaIcon} strokeWidth={1.8} className="size-3.5" />
						Pinch to zoom
					</span>
				</div>
			</div>
		</div>,
		document.body
	)
}
