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

export interface MeetingNotarizedPdfPreviewDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** Public HTTPS PDF URL from DocOnChain vault */
	notarizedPdfUrl: string
	/** Accessible title for iframe + dialog heading */
	documentLabel: string
}

/** In-meeting preview for the vault notarized PDF. External hosts may block iframes; “Open” always works. */
export function MeetingNotarizedPdfPreviewDialog({
	open,
	onOpenChange,
	notarizedPdfUrl,
	documentLabel,
}: MeetingNotarizedPdfPreviewDialogProps) {
	function openExternal() {
		window.open(notarizedPdfUrl, "_blank", "noopener,noreferrer")
	}

	React.useEffect(() => {
		if (!open) return
		let host = ""
		let pathSample = ""
		try {
			const u = new URL(notarizedPdfUrl)
			host = u.hostname
			pathSample = `${u.pathname}${u.search}`.slice(0, 220)
		} catch {
			pathSample = "(invalid-url)"
		}
		// eslint-disable-next-line no-console -- debug: correlate iframe PDF with vault resolution source in backend logs
		console.info("[qlegal:meeting-vault-preview] loading notarized PDF in dialog iframe", {
			documentLabel,
			urlHost: host,
			urlPathSample: pathSample,
			hint: "Backend [DocOnChain notarized PDF resolved] shows which API path produced this URL.",
		})
	}, [open, notarizedPdfUrl, documentLabel])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[min(90vh,900px)] w-[min(960px,calc(100vw-1.5rem))] flex-col gap-0 p-0 sm:max-w-[min(960px,calc(100vw-1.5rem))]">
				<DialogHeader className="flex shrink-0 flex-col gap-1 border-border border-b px-4 py-3 text-start sm:px-5">
					<DialogTitle className="text-base leading-tight">{documentLabel}</DialogTitle>
					<DialogDescription className="text-xs">
						Sealed PDF from DocOnChain. If the preview is blank, use Open in browser — some vault URLs block embedding.
					</DialogDescription>
				</DialogHeader>
				<div className="bg-muted/30 min-h-[min(72vh,640px)] flex-1 p-3 sm:p-4">
					<iframe
						title={`Notarized PDF: ${documentLabel}`}
						src={notarizedPdfUrl}
						className="bg-background size-full min-h-[min(68vh,600px)] rounded-md border shadow-sm"
					/>
				</div>
				<DialogFooter className="border-border shrink-0 border-t px-4 py-3 sm:justify-between sm:px-5">
					<Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
						Close
					</Button>
					<Button type="button" variant="default" size="sm" onClick={openExternal}>
						Open in new tab
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
