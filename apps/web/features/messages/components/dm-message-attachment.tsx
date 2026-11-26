"use client"

import * as React from "react"
import { Download04Icon, File01Icon, ImageNotFound01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	DmImageLightbox,
	useDmImageGallery,
} from "@/features/messages/components/dm-image-lightbox"
import { fetchDmFileBlob, saveDmBlob, useDmFileBlob } from "@/features/messages/lib/dm-file-blob"
import {
	dmDownloadFileName,
	dmLabelLooksLikeDocument,
	fileObjectIdFromDmFileUrl,
	isDmImageAttachment,
} from "@/features/messages/lib/upload-dm-attachment"

/**
 * T-013 §4: a QChat attachment. The fetched bytes decide what it is (`blob.type`), not the name:
 * an image gets a thumbnail that opens the lightbox, anything else (including a pre-fix photo
 * that was stored as a PDF) gets the file chip.
 */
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
	// A .pdf/.docx name is enough to draw the chip; anything else is fetched to see its type.
	const probe = Boolean(fileObjectId) && !dmLabelLooksLikeDocument(label)
	const file = useDmFileBlob(fileObjectId, { enabled: probe })
	const [downloading, setDownloading] = React.useState(false)
	const [lightboxOpen, setLightboxOpen] = React.useState(false)
	const gallery = useDmImageGallery()

	const isImage = file.status === "ready" && isDmImageAttachment(label, file.blob.type)
	const reportKind = gallery?.reportKind
	React.useEffect(() => {
		if (fileObjectId && reportKind && file.status === "ready") reportKind(fileObjectId, isImage)
	}, [file.status, fileObjectId, isImage, reportKind])

	async function handleDownload() {
		if (!fileObjectId) {
			window.open(fileUrl, "_blank", "noopener,noreferrer")
			return
		}
		setDownloading(true)
		try {
			const blob = file.status === "ready" ? file.blob : await fetchDmFileBlob(fileObjectId)
			saveDmBlob(blob, dmDownloadFileName(label, blob.type))
		} catch {
			toast.error("Could not download the attachment.")
		} finally {
			setDownloading(false)
		}
	}

	function openLightbox() {
		if (!fileObjectId) return
		if (gallery) gallery.open(fileObjectId)
		else setLightboxOpen(true)
	}

	if (!fileObjectId && !fileUrl) return null

	const frameClass = cn(
		"rounded-xl border",
		variant === "sent" ? "border-primary-foreground/20" : "border-border/60"
	)

	if (probe && (file.status === "loading" || file.status === "idle")) {
		return (
			<div className="mt-1.5">
				<Skeleton
					className="h-36 w-56 max-w-[min(20rem,100%)] rounded-xl"
					role="status"
					aria-label="Loading image"
				/>
			</div>
		)
	}

	if (isImage && file.status === "ready" && file.url) {
		return (
			<div className="group/dm-image relative mt-1.5 w-fit max-w-full">
				<button
					type="button"
					onClick={openLightbox}
					aria-label={label === "Attachment" ? "View image" : `View ${label}`}
					className={cn(
						frameClass,
						"focus-visible:outline-ring block max-w-[min(20rem,100%)] overflow-hidden outline-none focus-visible:outline-2 focus-visible:outline-offset-2",
						variant === "sent" && "focus-visible:outline-primary-foreground"
					)}
				>
					{/* min() with 100%: a 320px cap alone overflowed the ~270px bubble on phones. */}
					{/* eslint-disable-next-line @next/next/no-img-element -- authenticated blob preview */}
					<img
						src={file.url}
						alt={label === "Attachment" ? "Image" : label}
						className="block max-h-64 max-w-full object-contain"
						onLoad={event => {
							// No width/height on the DTO: size the box from the decoded image (§4.1).
							const img = event.currentTarget
							if (img.naturalWidth && img.naturalHeight) {
								img.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`
							}
						}}
					/>
				</button>
				<button
					type="button"
					onClick={() => void handleDownload()}
					disabled={downloading}
					aria-label={`Download ${label}`}
					className="focus-visible:outline-ring absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-black/55 text-white opacity-0 outline-none group-focus-within/dm-image:opacity-100 group-hover/dm-image:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition-opacity [@media(hover:none)]:opacity-100"
				>
					{downloading ? (
						<Spinner className="size-3.5" />
					) : (
						<HugeiconsIcon icon={Download04Icon} className="size-3.5" aria-hidden />
					)}
				</button>
				{!gallery ? (
					<DmImageLightbox
						items={[{ fileObjectId: fileObjectId!, label }]}
						openId={lightboxOpen ? fileObjectId : null}
						onOpenIdChange={id => setLightboxOpen(Boolean(id))}
					/>
				) : null}
			</div>
		)
	}

	if (file.status === "error" && isDmImageAttachment(label)) {
		return (
			<div
				className="border-muted-foreground bg-muted/40 text-foreground mt-1.5 flex w-56 max-w-[min(20rem,100%)] flex-col items-center gap-2 rounded-xl border border-dashed px-3 py-4 text-center"
				role="group"
				aria-label={`${label}: couldn't load image`}
			>
				<HugeiconsIcon
					icon={ImageNotFound01Icon}
					className="text-muted-foreground size-6"
					aria-hidden
				/>
				<p className="text-xs">Couldn&apos;t load image</p>
				<Button
					type="button"
					size="sm"
					variant="outline"
					onClick={() => void handleDownload()}
					disabled={downloading}
				>
					{downloading ? <Spinner className="size-3.5" /> : null}
					Download
				</Button>
			</div>
		)
	}

	return (
		<div className="mt-1.5">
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
