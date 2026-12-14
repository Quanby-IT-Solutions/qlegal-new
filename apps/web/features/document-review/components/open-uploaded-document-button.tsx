"use client"

import * as React from "react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { fetchReviewFileBlob } from "../lib/review-file-actions"
import type { UploadedDocument } from "./documents-upload-step"

/**
 * Client upload: replaces the live inline document preview. Loads the same file the
 * preview used and opens it in a new browser tab.
 */
export function OpenUploadedDocumentButton({
	fileObjectId,
	displayName,
	loadFile = fetchReviewFileBlob,
	className,
}: {
	fileObjectId: string
	displayName: string
	loadFile?: (id: string) => Promise<Blob>
	className?: string
}) {
	const [url, setUrl] = React.useState<string | null>(null)
	const [failed, setFailed] = React.useState(false)
	const [attempt, setAttempt] = React.useState(0)
	React.useEffect(() => {
		let active = true
		let objectUrl: string | undefined
		setUrl(null)
		setFailed(false)
		void loadFile(fileObjectId)
			.then(blob => {
				if (!active) return
				objectUrl = URL.createObjectURL(blob)
				setUrl(objectUrl)
			})
			.catch(() => {
				if (active) setFailed(true)
			})
		return () => {
			active = false
			if (objectUrl) URL.revokeObjectURL(objectUrl)
		}
	}, [fileObjectId, loadFile, attempt])

	const classes = cn(
		buttonVariants({ variant: "outline", size: "sm" }),
		"min-h-11 shrink-0 sm:min-h-9",
		className
	)
	if (url) {
		return (
			<a
				href={url}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={`Open document ${displayName} in a new tab`}
				className={classes}
			>
				Open document
			</a>
		)
	}
	if (failed) {
		return (
			<button
				type="button"
				className={classes}
				aria-label={`Retry opening document ${displayName}`}
				onClick={() => setAttempt(value => value + 1)}
			>
				Retry opening document
			</button>
		)
	}
	return (
		<button type="button" className={classes} disabled aria-label={`Open document ${displayName}`}>
			Open document
		</button>
	)
}

/** Step 1 / consultation: one row per uploaded document with its own Open document button. */
export function UploadedDocumentsOpenList({ documents }: { documents: UploadedDocument[] }) {
	return (
		<section
			aria-label="Uploaded documents"
			className="bg-card min-w-0 space-y-3 rounded-2xl border p-4 sm:p-5"
		>
			<h2 className="text-sm font-semibold">Your documents</h2>
			<ul className="space-y-2">
				{documents.map(doc => (
					<li
						key={doc.fileObjectId}
						className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
					>
						<span className="min-w-0 flex-1 truncate text-sm" title={doc.displayName}>
							{doc.displayName}
						</span>
						<OpenUploadedDocumentButton
							fileObjectId={doc.fileObjectId}
							displayName={doc.displayName}
						/>
					</li>
				))}
			</ul>
		</section>
	)
}
