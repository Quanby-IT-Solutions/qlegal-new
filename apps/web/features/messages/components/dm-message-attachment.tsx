"use client"

import * as React from "react"
import { Download04Icon, File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	fileObjectIdFromDmFileUrl,
	isDmImageAttachment,
} from "@/features/messages/lib/upload-dm-attachment"
import { env } from "@/env"

async function fetchDmFileBlob(fileObjectId: string): Promise<Blob> {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/${encodeURIComponent(fileObjectId)}`, {
		credentials: "include",
	})
	if (!res.ok) {
		let message = `Could not load attachment (${res.status})`
		try {
			const json = (await res.json()) as {
				error?: { message?: string }
				message?: string
			}
			const responseMessage = json.error?.message ?? json.message
			if (typeof responseMessage === "string" && responseMessage.trim()) {
				message = responseMessage.trim()
			}
		} catch {
			/* non-JSON response */
		}
		throw new Error(message)
	}
	return res.blob()
}

function sanitizeDownloadName(name: string): string {
	const trimmed = name.trim() || "attachment"
	return trimmed.replace(/[^\w.\-]+/g, "_").slice(0, 200)
}

export function DmMessageAttachment({
	fileUrl,
	fileName,
	variant,
}: {
	fileUrl: string
	fileName: string
	variant: "sent" | "received"
}) {
	const fileObjectId = fileObjectIdFromDmFileUrl(fileUrl)
	const label = fileName.trim() || "Attachment"
	const isImage = isDmImageAttachment(label)
	const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
	const [loadingPreview, setLoadingPreview] = React.useState(false)
	const [downloading, setDownloading] = React.useState(false)

	React.useEffect(() => {
		if (!isImage || !fileObjectId) return
		let revoked = false
		let objectUrl: string | null = null
		setLoadingPreview(true)
		void fetchDmFileBlob(fileObjectId)
			.then(blob => {
				if (revoked) return
				objectUrl = URL.createObjectURL(blob)
				setPreviewUrl(objectUrl)
			})
			.catch(() => {
				if (!revoked) setPreviewUrl(null)
			})
			.finally(() => {
				if (!revoked) setLoadingPreview(false)
			})
		return () => {
			revoked = true
			if (objectUrl) URL.revokeObjectURL(objectUrl)
		}
	}, [fileObjectId, isImage])

	async function handleDownload() {
		if (!fileObjectId) {
			window.open(fileUrl, "_blank", "noopener,noreferrer")
			return
		}
		setDownloading(true)
		try {
			const blob = await fetchDmFileBlob(fileObjectId)
			const url = URL.createObjectURL(blob)
			const anchor = document.createElement("a")
			anchor.href = url
			anchor.download = sanitizeDownloadName(label)
			anchor.rel = "noopener"
			document.body.appendChild(anchor)
			anchor.click()
			anchor.remove()
			URL.revokeObjectURL(url)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not download the attachment.")
		} finally {
			setDownloading(false)
		}
	}

	if (!fileObjectId && !fileUrl) return null

	return (
		<div className="mt-1.5 space-y-1.5">
			{isImage ? (
				<div
					className={cn(
						"overflow-hidden rounded-xl border",
						variant === "sent" ? "border-primary-foreground/20" : "border-border/60"
					)}
				>
					{loadingPreview ? (
						<div className="bg-muted/40 flex h-36 w-full max-w-xs items-center justify-center">
							<Spinner className="size-5" />
						</div>
					) : previewUrl ? (
						// eslint-disable-next-line @next/next/no-img-element -- authenticated blob preview
						<img src={previewUrl} alt={label} className="max-h-64 max-w-xs object-contain" />
					) : (
						<button
							type="button"
							onClick={() => void handleDownload()}
							className="bg-muted/40 text-muted-foreground flex h-28 w-full max-w-xs items-center justify-center gap-2 text-xs"
						>
							<HugeiconsIcon icon={File01Icon} className="size-4" />
							Open image
						</button>
					)}
				</div>
			) : null}

			<div
				className={cn(
					"flex max-w-xs items-center gap-2 rounded-xl border px-2.5 py-2",
					variant === "sent"
						? "border-primary-foreground/20 bg-primary-foreground/10"
						: "border-border/60 bg-background/70"
				)}
			>
				<HugeiconsIcon icon={File01Icon} className="size-4 shrink-0 opacity-80" />
				<p className="min-w-0 flex-1 truncate text-xs font-medium">{label}</p>
				<Button
					type="button"
					size="icon"
					variant="ghost"
					className="size-7 shrink-0"
					onClick={() => void handleDownload()}
					disabled={downloading}
					aria-label={`Download ${label}`}
				>
					{downloading ? (
						<Spinner className="size-3.5" />
					) : (
						<HugeiconsIcon icon={Download04Icon} className="size-3.5" />
					)}
				</Button>
			</div>
		</div>
	)
}
