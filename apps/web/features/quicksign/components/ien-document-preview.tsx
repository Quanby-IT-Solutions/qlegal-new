"use client"

import * as React from "react"

import { DocumentPreviewWithKycPanel } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"

export function IenDocumentPreview({
	documentFileId,
	documentName,
}: {
	documentFileId: string | null | undefined
	documentName: string
}) {
	const previewRef = React.useRef<HTMLDivElement>(null)
	const [nearViewport, setNearViewport] = React.useState(false)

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
			<div className="bg-muted/20 text-muted-foreground flex h-[min(72vh,820px)] min-h-[28rem] items-center justify-center rounded-2xl border px-6 text-center text-sm">
				The document preview is not available yet.
			</div>
		)
	}

	return (
		<div
			ref={previewRef}
			className="bg-background relative flex h-[min(72vh,820px)] min-h-[28rem] min-w-0 flex-col overflow-hidden rounded-2xl border"
		>
			<div className="border-border flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5">
				<div className="min-w-0">
					<p className="truncate text-xs font-medium" title={documentName}>
						{documentName}
					</p>
					<p className="text-muted-foreground text-[0.6875rem]">Document preview</p>
				</div>
			</div>
			<DocumentPreviewWithKycPanel
				fileObjectId={documentFileId}
				displayName={documentName}
				viewerHash="#view=FitH"
				active={nearViewport}
				className="min-h-0 flex-1"
			/>
			{!nearViewport ? (
				<div className="text-muted-foreground pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs">
					Document preview loads when this item is in view.
				</div>
			) : null}
		</div>
	)
}
