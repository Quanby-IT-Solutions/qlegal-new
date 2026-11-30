"use client"

import * as React from "react"
import { Cancel01Icon, Copy01Icon, File02Icon, ViewFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { openReviewFile } from "@/features/document-review/lib/review-file-actions"
import {
	secretaryDocumentShareDetails,
	secretaryDocumentShareSourceLabel,
	type SecretaryDocumentShare,
} from "@/features/messages/lib/secretary-document-share"
import {
	dmFileUrlFromObjectId,
	isDmImageAttachment,
} from "@/features/messages/lib/upload-dm-attachment"
import { env } from "@/env"

type ShareCardVariant = "sent" | "received" | "compose"

async function fetchShareFileBlob(fileObjectId: string): Promise<Blob> {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/${encodeURIComponent(fileObjectId)}`, {
		credentials: "include",
	})
	if (!res.ok) {
		throw new Error(`Could not load document (${res.status})`)
	}
	return res.blob()
}

async function renderPdfPreview(blob: Blob): Promise<string> {
	const pdfjs = await import("pdfjs-dist")
	pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
	const data = new Uint8Array(await blob.arrayBuffer())
	const loadingTask = pdfjs.getDocument({ data })
	const doc = await loadingTask.promise
	const page = await doc.getPage(1)
	const viewport = page.getViewport({ scale: 1.4 })
	const canvas = document.createElement("canvas")
	canvas.width = viewport.width
	canvas.height = viewport.height
	const context = canvas.getContext("2d")
	if (!context) {
		await loadingTask.destroy()
		throw new Error("Could not render document preview")
	}
	await page.render({ canvas, canvasContext: context, viewport }).promise
	await loadingTask.destroy()
	return canvas.toDataURL("image/jpeg", 0.86)
}

function formatScheduledDetail(value: string): string {
	try {
		const date = new Date(value)
		if (Number.isNaN(date.getTime())) return value
		return format(date, "PPp")
	} catch {
		return value
	}
}

export function SecretaryDocumentShareCard({
	share,
	fileUrl,
	variant = "received",
	onRemove,
}: {
	share: SecretaryDocumentShare
	fileUrl?: string | null
	variant?: ShareCardVariant
	onRemove?: () => void
}) {
	const resolvedFileUrl = fileUrl?.trim() || dmFileUrlFromObjectId(share.fileObjectId)
	const isImage = isDmImageAttachment(share.displayName)
	const isPdf = /\.pdf$/i.test(share.displayName)
	const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
	const [loadingPreview, setLoadingPreview] = React.useState(isImage || isPdf)
	const [opening, setOpening] = React.useState(false)
	const details = secretaryDocumentShareDetails(share).map(detail =>
		detail.label === "Scheduled"
			? { ...detail, value: formatScheduledDetail(detail.value) }
			: detail
	)

	React.useEffect(() => {
		if (!isImage && !isPdf) {
			setLoadingPreview(false)
			return
		}
		let revoked = false
		let objectUrl: string | null = null
		setLoadingPreview(true)
		void fetchShareFileBlob(share.fileObjectId)
			.then(async blob => {
				if (revoked) return
				// T-013: the bytes decide. A photo stored as a PDF before the fix previews as a PDF.
				if (isDmImageAttachment(share.displayName, blob.type)) {
					objectUrl = URL.createObjectURL(blob)
					setPreviewUrl(objectUrl)
					return
				}
				if (blob.type ? /^application\/pdf\b/i.test(blob.type) : isPdf) {
					setPreviewUrl(await renderPdfPreview(blob))
					return
				}
				setPreviewUrl(null)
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
	}, [isImage, isPdf, share.displayName, share.fileObjectId])

	async function handleOpen() {
		setOpening(true)
		try {
			await openReviewFile(share.fileObjectId)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open document")
		} finally {
			setOpening(false)
		}
	}

	async function handleCopyLink() {
		try {
			await navigator.clipboard.writeText(resolvedFileUrl)
			toast.success("File link copied")
		} catch {
			toast.error("Could not copy the file link")
		}
	}

	const sent = variant === "sent"

	return (
		<div
			className={cn(
				"w-[16.5rem] overflow-hidden rounded-2xl border shadow-xs sm:w-[18rem]",
				sent
					? "border-primary/30 bg-primary text-primary-foreground"
					: "border-border/70 bg-background",
				variant === "compose" && "bg-card text-card-foreground"
			)}
		>
			<button
				type="button"
				onClick={() => void handleOpen()}
				className={cn(
					"relative block w-full overflow-hidden text-left",
					sent ? "bg-primary-foreground/10" : "bg-muted/60"
				)}
				aria-label={`Open ${share.displayName}`}
			>
				{loadingPreview ? (
					<div className="flex h-40 items-center justify-center">
						<Spinner className="size-5" />
					</div>
				) : previewUrl ? (
					// eslint-disable-next-line @next/next/no-img-element -- authenticated blob / canvas preview
					<img src={previewUrl} alt="" className="h-40 w-full object-cover object-top" />
				) : (
					<div className="flex h-40 flex-col items-center justify-center gap-2 px-4">
						<div
							className={cn(
								"flex size-12 items-center justify-center rounded-xl",
								sent ? "bg-primary-foreground/15" : "bg-background"
							)}
						>
							<HugeiconsIcon icon={File02Icon} className="size-6" />
						</div>
						<p className="line-clamp-2 text-center text-xs font-medium">{share.displayName}</p>
					</div>
				)}
			</button>

			<div className="space-y-2 px-3 py-2.5">
				<div className="flex items-start gap-2">
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm font-semibold">{share.displayName}</p>
						<p
							className={cn(
								"truncate text-[0.6875rem]",
								sent ? "text-primary-foreground/80" : "text-muted-foreground"
							)}
						>
							{share.sourceLabel.trim() || secretaryDocumentShareSourceLabel(share.sourceKind)}
						</p>
					</div>
					{onRemove ? (
						<Button
							type="button"
							size="icon"
							variant="ghost"
							className="size-7 shrink-0"
							onClick={onRemove}
							aria-label={`Remove ${share.displayName}`}
						>
							<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
						</Button>
					) : null}
				</div>

				<dl className="space-y-1">
					{details.map(detail => (
						<div key={detail.label} className="flex items-start justify-between gap-3">
							<dt
								className={cn(
									"shrink-0 text-[0.625rem] tracking-wide uppercase",
									sent ? "text-primary-foreground/70" : "text-muted-foreground"
								)}
							>
								{detail.label}
							</dt>
							<dd className="text-right text-[0.6875rem] leading-4 font-medium wrap-break-word">
								{detail.value}
							</dd>
						</div>
					))}
				</dl>

				<div
					className={cn(
						"rounded-lg px-2 py-1.5",
						sent ? "bg-primary-foreground/10" : "bg-muted/50"
					)}
				>
					<p
						className={cn(
							"text-[0.625rem] tracking-wide uppercase",
							sent ? "text-primary-foreground/70" : "text-muted-foreground"
						)}
					>
						File link
					</p>
					<p className="mt-0.5 font-mono text-[0.625rem] leading-4 break-all">{resolvedFileUrl}</p>
				</div>

				<div className="flex items-center gap-1.5">
					<Button
						type="button"
						size="sm"
						variant={sent ? "secondary" : "outline"}
						className="h-7 flex-1 px-2 text-[0.6875rem]"
						onClick={() => void handleOpen()}
						disabled={opening}
					>
						{opening ? (
							<Spinner className="size-3.5" />
						) : (
							<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" />
						)}
						Open
					</Button>
					<Button
						type="button"
						size="sm"
						variant="ghost"
						className="h-7 px-2 text-[0.6875rem]"
						onClick={() => void handleCopyLink()}
					>
						<HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
						Copy link
					</Button>
				</div>
			</div>
		</div>
	)
}
