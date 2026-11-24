"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

import {
	downloadPostpaidInvoicePreview,
	revokePostpaidInvoicePreview,
	type PostpaidInvoicePreview,
} from "../lib/export-postpaid-invoice"

type PostpaidInvoicePreviewDialogProps = {
	preview: PostpaidInvoicePreview | null
	periodLabel: string | null
	onOpenChange: (open: boolean) => void
}

/** In-app CSV/PDF invoice preview with an explicit Download action. */
export function PostpaidInvoicePreviewDialog({
	preview,
	periodLabel,
	onOpenChange,
}: PostpaidInvoicePreviewDialogProps) {
	const open = preview !== null
	const formatLabel = preview?.format === "pdf" ? "PDF" : "CSV"

	React.useEffect(() => {
		return () => {
			revokePostpaidInvoicePreview(preview)
		}
	}, [preview])

	function handleOpenChange(next: boolean) {
		if (!next) onOpenChange(false)
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="flex h-[min(90vh,52rem)] max-w-[min(96vw,48rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
				<DialogHeader className="border-border shrink-0 border-b px-4 py-3 pr-12">
					<DialogTitle className="text-base">
						Invoice {formatLabel}
						{periodLabel ? ` · ${periodLabel}` : ""}
					</DialogTitle>
					<DialogDescription className="truncate text-xs">
						{preview?.filename ?? "Postpaid Qredit invoice"}
					</DialogDescription>
				</DialogHeader>

				<div className="bg-muted/40 min-h-0 flex-1 overflow-hidden border-b">
					{preview?.format === "pdf" ? (
						<iframe
							title={preview.filename}
							src={preview.blobUrl}
							className="h-full min-h-[70vh] w-full border-0 bg-white"
						/>
					) : preview?.format === "csv" ? (
						<pre className="text-foreground h-full min-h-[70vh] overflow-auto p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
							{preview.csv}
						</pre>
					) : null}
				</div>

				<div className="border-border shrink-0 px-4 py-3">
					<DialogFooter className="gap-2 sm:justify-end">
						<Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
							Close
						</Button>
						<Button
							type="button"
							disabled={!preview}
							onClick={() => {
								if (preview) downloadPostpaidInvoicePreview(preview)
							}}
						>
							Download
						</Button>
					</DialogFooter>
				</div>
			</DialogContent>
		</Dialog>
	)
}
