"use client"

import * as React from "react"

import { ScrollablePdfPreview } from "@/core/components/scrollable-pdf-preview"
import { Button } from "@/core/components/ui/button"

import { fetchReviewFileBlob } from "../lib/review-file-actions"
import type { UploadedDocument } from "./documents-upload-step"

export function TransactionDocumentPreview({
	documents,
	selectedIndex,
	onSelect,
	loadFile = fetchReviewFileBlob,
	sticky = true,
}: {
	documents: UploadedDocument[]
	selectedIndex: number
	onSelect: (index: number) => void
	loadFile?: (id: string) => Promise<Blob>
	sticky?: boolean
}) {
	const [mobileOpen, setMobileOpen] = React.useState(false)
	const [desktop, setDesktop] = React.useState(false)
	React.useEffect(() => {
		const media = window.matchMedia("(min-width: 1024px)")
		const update = () => setDesktop(media.matches)
		update()
		media.addEventListener("change", update)
		return () => media.removeEventListener("change", update)
	}, [])
	const previewId = React.useId()
	const selected = documents[selectedIndex] ?? documents[0]
	const selectedId = selected?.fileObjectId
	const [preview, setPreview] = React.useState<{ id: string; url: string } | null>(null)
	const [error, setError] = React.useState("")
	const [retry, setRetry] = React.useState(0)
	React.useEffect(() => {
		let active = true
		let url: string | undefined
		setError("")
		setPreview(null)
		if (selectedId && (desktop || mobileOpen))
			void loadFile(selectedId)
				.then(blob => {
					if (!active) return
					url = URL.createObjectURL(blob)
					setPreview({ id: selectedId, url })
				})
				.catch(() => {
					if (active)
						setError("Could not load the document preview. Your uploaded file is still attached.")
				})
		return () => {
			active = false
			if (url) URL.revokeObjectURL(url)
		}
	}, [selectedId, retry, desktop, mobileOpen, loadFile])
	const url = preview?.id === selected?.fileObjectId ? preview?.url : undefined
	return (
		<section
			aria-label="Document preview"
			className={`bg-muted/30 mb-4 min-w-0 overflow-hidden rounded-2xl border lg:mb-0 lg:flex lg:h-[calc(100dvh-6rem)] lg:flex-col ${sticky ? "lg:sticky lg:top-20" : ""}`}
		>
			<div className="bg-card flex shrink-0 flex-wrap items-center gap-3 border-b p-4">
				<h2 className="font-semibold">Document preview</h2>
				<Button
					type="button"
					variant="outline"
					className="ml-auto min-h-11 lg:hidden"
					aria-expanded={mobileOpen}
					aria-controls={previewId}
					onClick={() => setMobileOpen(value => !value)}
				>
					{mobileOpen ? "Hide preview" : "Show preview"}
				</Button>
				{documents.length > 0 && (
					<select
						aria-label="Preview document"
						className="bg-background min-h-11 w-full max-w-full min-w-0 rounded-md border p-2 text-base lg:text-sm"
						value={selected?.fileObjectId}
						onChange={event =>
							onSelect(documents.findIndex(doc => doc.fileObjectId === event.target.value))
						}
					>
						{documents.map(doc => (
							<option key={doc.fileObjectId} value={doc.fileObjectId}>
								{doc.displayName}
							</option>
						))}
					</select>
				)}
			</div>
			<div
				id={previewId}
				className={
					mobileOpen
						? "flex min-h-0 flex-1 flex-col"
						: "hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
				}
			>
				{url ? (
					<ScrollablePdfPreview
						title={selected?.displayName ?? "Document preview"}
						src={url}
						className="h-[60dvh] w-full lg:h-auto lg:min-h-0 lg:flex-1"
					/>
				) : (
					<div
						className="text-muted-foreground flex min-h-72 flex-col items-center justify-center gap-3 p-8 text-center text-sm lg:min-h-[60dvh]"
						role="status"
					>
						{error ||
							(selected
								? "Loading document preview…"
								: "Upload a document to preview it here. Complete the request details below.")}
						{error && (
							<Button type="button" variant="outline" onClick={() => setRetry(value => value + 1)}>
								Retry preview
							</Button>
						)}
					</div>
				)}
				{url && (
					<a
						href={url}
						target="_blank"
						rel="noopener noreferrer"
						className="bg-card block shrink-0 border-t p-3 text-center text-sm underline"
					>
						Open PDF in new tab
					</a>
				)}
			</div>
		</section>
	)
}
