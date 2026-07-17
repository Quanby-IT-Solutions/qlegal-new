"use client"

import { useState } from "react"
import { FullScreenIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import type { DraftStreamState } from "@/features/contract-copilot/api/contract-copilot.hooks"
import { CreateDocumentPreview } from "@/features/contract-copilot/components/create-document-preview"

interface DocumentPreviewPanelProps {
	state: DraftStreamState
	isStreaming: boolean
	canClose: boolean
	onClose: () => void
	onReviewDraft: (draft: string) => void
}

export function DocumentPreviewPanel({
	state,
	isStreaming,
	canClose,
	onClose,
	onReviewDraft,
}: DocumentPreviewPanelProps) {
	const [isFullscreenOpen, setIsFullscreenOpen] = useState(false)
	const statusText = isStreaming ? "Live draft" : "Generated contract"

	return (
		<>
			<aside className="bg-background min-h-96 overflow-hidden rounded-lg border p-3 lg:min-h-0">
				<div className="mb-3 flex items-center justify-between gap-3">
					<div>
						<p className="text-sm font-medium">Document Preview</p>
						<p className="text-muted-foreground text-xs">{statusText}</p>
					</div>
					<div className="flex shrink-0 items-center gap-1.5">
						<Button
							type="button"
							size="sm"
							variant="outline"
							onClick={() => setIsFullscreenOpen(true)}
						>
							<HugeiconsIcon icon={FullScreenIcon} strokeWidth={2} />
							<span className="hidden sm:inline">Full screen</span>
							<span className="sr-only sm:hidden">Open full screen preview</span>
						</Button>
						{canClose ? (
							<Button type="button" size="sm" variant="ghost" onClick={onClose}>
								Close
							</Button>
						) : null}
					</div>
				</div>
				<div className="h-[calc(100%-3.25rem)]">
					<CreateDocumentPreview state={state} onReviewDraft={onReviewDraft} />
				</div>
			</aside>

			<Dialog open={isFullscreenOpen} onOpenChange={setIsFullscreenOpen}>
				<DialogContent className="grid h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden rounded-lg p-4 sm:max-w-none">
					<DialogHeader className="pr-10">
						<DialogTitle>Document Preview</DialogTitle>
						<DialogDescription>{statusText}</DialogDescription>
					</DialogHeader>
					<div className="min-h-0">
						<CreateDocumentPreview
							state={state}
							onReviewDraft={onReviewDraft}
							printAreaId="contract-copilot-fullscreen-print-area"
						/>
					</div>
				</DialogContent>
			</Dialog>
		</>
	)
}
