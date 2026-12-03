"use client"

import * as React from "react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MobileFullscreenDocumentViewer } from "./mobile-fullscreen-document-viewer"
import { PdfFirstPageThumbnail } from "./pdf-first-page-thumbnail"

/** Mobile replacement for the long inline PDF preview: a tappable card that opens full screen. */
export function MobileDocumentPreviewCard({
	fileObjectId,
	displayName,
}: {
	fileObjectId: string
	displayName: string
}) {
	const [open, setOpen] = React.useState(false)
	const title = displayName.trim() || "Document"
	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				aria-haspopup="dialog"
				aria-label={`Preview document: ${title}`}
				className="bg-card hover:bg-muted/40 focus-visible:ring-ring flex min-h-11 w-full items-center gap-4 rounded-xl border p-3 text-left shadow-xs outline-none focus-visible:ring-2"
			>
				<PdfFirstPageThumbnail fileObjectId={fileObjectId} className="h-24 w-[4.5rem]" />
				<span className="min-w-0 flex-1">
					<span className="block font-semibold">Preview document</span>
					<span className="text-muted-foreground block truncate text-sm">
						{title} · Opens full screen
					</span>
				</span>
				<HugeiconsIcon
					icon={ArrowRight01Icon}
					strokeWidth={2}
					className="text-muted-foreground size-5 shrink-0"
					aria-hidden
				/>
			</button>
			<MobileFullscreenDocumentViewer
				open={open}
				onOpenChange={setOpen}
				fileObjectId={fileObjectId}
				displayName={title}
			/>
		</>
	)
}
