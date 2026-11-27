"use client"

import * as React from "react"

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

import { revisionPreviewUrl } from "../api/notarized-revisions.hooks"
import { RevisionPdfDocument, RevisionPdfPage, useRevisionPdf } from "./revision-pdf"

const PREVIEW_WIDTH = 720

/** Full composed draft (watermarked "DRAFT REVISION – NOT VALID"), rendered server-side. */
export function DraftPreviewDialog({
	open,
	onOpenChange,
	revisionId,
	draftVersion,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	revisionId: string
	draftVersion: number
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
				<DialogHeader>
					<DialogTitle>Draft preview</DialogTitle>
					<DialogDescription>
						DRAFT REVISION – NOT VALID. This is how the corrected copy will look once published.
					</DialogDescription>
				</DialogHeader>
				{open ? <PreviewBody revisionId={revisionId} draftVersion={draftVersion} /> : null}
			</DialogContent>
		</Dialog>
	)
}

function PreviewBody({ revisionId, draftVersion }: { revisionId: string; draftVersion: number }) {
	const pdf = useRevisionPdf(revisionPreviewUrl(revisionId), draftVersion)
	const [pageCount, setPageCount] = React.useState(0)
	if (pdf.status === "loading") {
		return <p className="text-muted-foreground text-sm">Building the preview…</p>
	}
	if (pdf.status === "error") {
		return (
			<p
				role="alert"
				className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
			>
				{pdf.httpStatus === 429
					? "Preview is temporarily limited. Try again in a minute."
					: pdf.message}
			</p>
		)
	}
	return (
		<div className="bg-muted/40 space-y-4 rounded-lg p-3">
			<RevisionPdfDocument bytes={pdf.bytes} onPageCount={setPageCount}>
				{Array.from({ length: pageCount }, (_, index) => (
					<PreviewPage key={index} pageNumber={index + 1} />
				))}
			</RevisionPdfDocument>
		</div>
	)
}

function PreviewPage({ pageNumber }: { pageNumber: number }) {
	return (
		<div className="mb-4">
			<RevisionPdfPage
				pageNumber={pageNumber}
				widthPx={PREVIEW_WIDTH}
				label={`Preview page ${pageNumber}`}
			/>
		</div>
	)
}
