"use client"

import * as React from "react"

import { PdfViewerWithOverlay, type FieldOverlay } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

import { QSIGN_PDF_WORKER_SRC } from "../lib/pdf-worker"

type QsignDocumentPreviewDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	description: React.ReactNode
	/** The same file the screen already shows (the composed notarial preview when there is one). */
	documentUrl: string | null
	fields: readonly FieldOverlay[]
	/** Optional key: who each colour belongs to. */
	legend?: readonly { label: string; color: string }[]
}

/**
 * A read-only look at the document: no editing handles, no signing, nothing saved.
 * Plotting uses it to show where fields sit; signing uses it to show the signed appearance.
 * It is always optional: opening or skipping it never changes whether Complete is available.
 */
export function QsignDocumentPreviewDialog({
	open,
	onOpenChange,
	title,
	description,
	documentUrl,
	fields,
	legend,
}: QsignDocumentPreviewDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				// Above the phone ceremony shell, which stacks its own layers at z-100+.
				overlayClassName="z-[130]"
				className="z-[131] flex h-[100dvh] w-screen max-w-none flex-col gap-3 overflow-hidden rounded-none p-3 sm:h-[min(94dvh,1000px)] sm:w-[min(97vw,1280px)] sm:max-w-none sm:rounded-xl sm:p-4"
				data-testid="qsign-document-preview"
			>
				<DialogHeader className="pr-8">
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
					{legend && legend.length > 0 ? (
						<ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Who is who">
							{legend.map(item => (
								<li key={`${item.label}:${item.color}`} className="flex items-center gap-1.5">
									<span
										className="size-2.5 shrink-0 rounded-sm"
										style={{ backgroundColor: item.color }}
										aria-hidden
									/>
									{item.label}
								</li>
							))}
						</ul>
					) : null}
				</DialogHeader>
				<div className="bg-muted/20 relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border">
					{documentUrl ? (
						<PdfViewerWithOverlay
							fileUrl={documentUrl}
							workerSrc={QSIGN_PDF_WORKER_SRC}
							fields={[...fields]}
							fitMode="width"
							bare
							className="h-full min-h-0 flex-1"
						/>
					) : (
						<p className="text-muted-foreground p-6 text-center text-sm">Loading document…</p>
					)}
				</div>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Close preview
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
