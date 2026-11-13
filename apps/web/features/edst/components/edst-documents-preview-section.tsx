"use client"

import * as React from "react"

import type { AppointmentEdstDocument } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	DocumentPreviewWithKycDialog,
	DocumentPreviewWithKycPanel,
} from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { previewChipLabel } from "@/features/edst/lib/edst-receipt-draft"

export function EdstDocumentsPreviewSection({
	documents,
	selectedId,
	onSelect,
	focusToken,
}: {
	documents: { doc: AppointmentEdstDocument; label: string }[]
	selectedId: string
	onSelect: (fileObjectId: string) => void
	/** Incremented when the editor asks to jump to this preview. */
	focusToken: number
}) {
	const previewRef = React.useRef<HTMLElement>(null)
	const [fullPreviewOpen, setFullPreviewOpen] = React.useState(false)
	const selectedIndex = documents.findIndex(d => d.doc.fileObjectId === selectedId)
	const selected = selectedIndex >= 0 ? documents[selectedIndex] : documents[0]
	const multi = documents.length > 1

	React.useEffect(() => {
		if (focusToken <= 0) return
		const node = previewRef.current
		if (!node || typeof node.scrollIntoView !== "function") return
		node.scrollIntoView({ behavior: "smooth", block: "start" })
	}, [focusToken])

	if (!selected) return null

	return (
		<section
			ref={previewRef}
			className="min-w-0 space-y-3 border-t pt-4"
			id="edst-document-previews"
		>
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="min-w-0 space-y-1">
					<p className="text-sm font-medium">Document previews</p>
					<p className="text-muted-foreground text-xs">
						{multi
							? "All receipts are above. Switch documents here when you need to verify contents."
							: "Receipt fields are above. Open the PDF here when you need to verify contents."}
					</p>
				</div>
				<Button type="button" variant="outline" size="sm" onClick={() => setFullPreviewOpen(true)}>
					Open full preview
				</Button>
			</div>

			{multi ? (
				<div className="flex flex-wrap gap-2" role="tablist" aria-label="Stamped documents">
					{documents.map(({ doc, label }, index) => {
						const active = doc.fileObjectId === selected.doc.fileObjectId
						const chip = previewChipLabel(index, label)
						return (
							<button
								key={doc.fileObjectId}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => onSelect(doc.fileObjectId)}
								className={cn(
									"max-w-56 min-w-0 truncate rounded-md border px-3 py-1.5 text-left text-xs transition-colors",
									active
										? "border-primary bg-primary/5 text-foreground font-medium"
										: "border-border text-muted-foreground hover:bg-muted/50"
								)}
								title={chip}
							>
								{chip}
							</button>
						)
					})}
				</div>
			) : null}

			<div className="h-[min(55vh,36rem)] overflow-hidden rounded-lg border">
				<DocumentPreviewWithKycPanel
					key={selected.doc.fileObjectId}
					fileObjectId={selected.doc.fileObjectId}
					displayName={selected.label}
					viewerHash="#view=FitH"
					className="h-full min-h-[min(55vh,36rem)]"
				/>
			</div>

			<DocumentPreviewWithKycDialog
				open={fullPreviewOpen}
				onOpenChange={setFullPreviewOpen}
				fileObjectId={selected.doc.fileObjectId}
				displayName={selected.label}
				description="Review the stamped document while entering BIR eDST receipt details."
				viewerHash="#view=FitH"
			/>
		</section>
	)
}
