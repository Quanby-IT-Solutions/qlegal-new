"use client"

import * as React from "react"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	Cancel01Icon,
	Download04Icon,
	ZoomInAreaIcon,
	ZoomOutAreaIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { saveDmBlob, useDmFileBlob } from "@/features/messages/lib/dm-file-blob"
import { parseSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"
import {
	dmDownloadFileName,
	fileObjectIdFromDmFileUrl,
	isDmPreviewableImageMime,
} from "@/features/messages/lib/upload-dm-attachment"

/** One image attachment the thread has loaded (one `fileUrl` per message, §4.3). */
export type DmGalleryItem = { fileObjectId: string; label: string }

type GalleryContextValue = {
	/** An attachment reports what its bytes turned out to be; only images join the gallery. */
	reportKind: (fileObjectId: string, isImage: boolean) => void
	open: (fileObjectId: string) => void
}

const GalleryContext = React.createContext<GalleryContextValue | null>(null)

export function useDmImageGallery(): GalleryContextValue | null {
	return React.useContext(GalleryContext)
}

/**
 * T-013 §4.3: pages through the image messages already loaded in this thread, in thread order.
 * It never loads history to build the gallery.
 */
export function DmImageGalleryProvider({
	items,
	children,
}: {
	items: DmGalleryItem[]
	children: React.ReactNode
}) {
	const [kinds, setKinds] = React.useState<Record<string, boolean>>({})
	const [openId, setOpenId] = React.useState<string | null>(null)

	const reportKind = React.useCallback((fileObjectId: string, isImage: boolean) => {
		setKinds(prev => (prev[fileObjectId] === isImage ? prev : { ...prev, [fileObjectId]: isImage }))
	}, [])

	const gallery = React.useMemo(() => {
		const seen = new Set<string>()
		return items.filter(item => {
			if (!kinds[item.fileObjectId] || seen.has(item.fileObjectId)) return false
			seen.add(item.fileObjectId)
			return true
		})
	}, [items, kinds])

	const value = React.useMemo(() => ({ reportKind, open: setOpenId }), [reportKind])

	return (
		<GalleryContext.Provider value={value}>
			{children}
			<DmImageLightbox items={gallery} openId={openId} onOpenIdChange={setOpenId} />
		</GalleryContext.Provider>
	)
}

const STAGE_BUTTON_CLASS =
	"bg-white/12 text-white hover:bg-white/20 focus-visible:outline-white/70 flex size-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"

/** Full-size viewer on the shared Dialog: dark stage, close, name, counter, 1×/2×, download. */
export function DmImageLightbox({
	items,
	openId,
	onOpenIdChange,
}: {
	items: DmGalleryItem[]
	openId: string | null
	onOpenIdChange: (fileObjectId: string | null) => void
}) {
	const index = openId ? items.findIndex(item => item.fileObjectId === openId) : -1
	const current = index >= 0 ? items[index] : openId ? { fileObjectId: openId, label: "" } : null
	const file = useDmFileBlob(current?.fileObjectId ?? null, { enabled: Boolean(current) })
	const [zoomed, setZoomed] = React.useState(false)
	const many = items.length > 1 && index >= 0
	const label = current?.label.trim() || "Image preview"

	React.useEffect(() => setZoomed(false), [openId])

	const go = (step: number) => {
		if (!many) return
		const next = items[(index + step + items.length) % items.length]
		if (next) onOpenIdChange(next.fileObjectId)
	}

	const isImage = file.status === "ready" && isDmPreviewableImageMime(file.blob.type)

	return (
		<Dialog
			open={Boolean(current)}
			onOpenChange={open => {
				if (!open) onOpenIdChange(null)
			}}
			disablePointerDismissal={false}
		>
			<DialogContent
				showCloseButton={false}
				overlayClassName="bg-black/80 supports-backdrop-filter:backdrop-blur-none"
				className="flex h-[min(100svh-2rem,56rem)] max-w-[calc(100%-2rem)] gap-3 bg-transparent p-0 text-white shadow-none ring-0 sm:max-w-5xl"
				onKeyDown={event => {
					if (event.key === "ArrowLeft") {
						event.preventDefault()
						go(-1)
					} else if (event.key === "ArrowRight") {
						event.preventDefault()
						go(1)
					}
				}}
			>
				<div className="flex items-center gap-3">
					<DialogClose className={STAGE_BUTTON_CLASS} aria-label="Close">
						<HugeiconsIcon icon={Cancel01Icon} className="size-4" aria-hidden />
					</DialogClose>
					<DialogTitle className="min-w-0 flex-1 truncate text-sm font-medium text-white">
						{label}
					</DialogTitle>
					{many ? (
						<p className="shrink-0 text-xs text-white/80" aria-live="polite">
							{index + 1} of {items.length}
						</p>
					) : null}
					<button
						type="button"
						className={STAGE_BUTTON_CLASS}
						onClick={() => setZoomed(value => !value)}
						disabled={!isImage}
						aria-label={zoomed ? "Zoom out" : "Zoom in"}
						aria-pressed={zoomed}
					>
						<HugeiconsIcon
							icon={zoomed ? ZoomOutAreaIcon : ZoomInAreaIcon}
							className="size-4"
							aria-hidden
						/>
					</button>
					<button
						type="button"
						className={STAGE_BUTTON_CLASS}
						onClick={() => {
							if (file.status === "ready") {
								saveDmBlob(file.blob, dmDownloadFileName(label, file.blob.type))
							}
						}}
						disabled={file.status !== "ready"}
						aria-label="Download"
					>
						<HugeiconsIcon icon={Download04Icon} className="size-4" aria-hidden />
					</button>
				</div>
				{many ? (
					<DialogDescription className="sr-only">
						Use arrow keys to see other images.
					</DialogDescription>
				) : null}
				<div className="relative flex min-h-0 flex-1 items-center justify-center">
					{many ? (
						<button
							type="button"
							className={cn(STAGE_BUTTON_CLASS, "absolute left-0 z-10")}
							onClick={() => go(-1)}
							aria-label="Previous image"
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
						</button>
					) : null}
					<div
						className={cn(
							"flex max-h-full max-w-full items-center justify-center",
							zoomed ? "overflow-auto" : "overflow-hidden"
						)}
					>
						{file.status === "ready" && isImage && file.url ? (
							// eslint-disable-next-line @next/next/no-img-element -- authenticated blob preview
							<img
								src={file.url}
								alt={label}
								className={cn(
									"max-h-[70vh] max-w-full origin-center object-contain motion-safe:transition-transform",
									zoomed && "scale-200"
								)}
							/>
						) : file.status === "ready" ? (
							<p className="text-sm text-white/80">This file isn&apos;t an image. Use Download.</p>
						) : file.status === "error" ? (
							<p className="text-sm text-white/80">Couldn&apos;t load image</p>
						) : (
							<div className="flex flex-col items-center gap-2">
								<Skeleton className="h-64 w-80 max-w-full rounded-xl bg-white/12" />
								<p className="text-xs text-white/80">Loading image…</p>
							</div>
						)}
					</div>
					{many ? (
						<button
							type="button"
							className={cn(STAGE_BUTTON_CLASS, "absolute right-0 z-10")}
							onClick={() => go(1)}
							aria-label="Next image"
						>
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" aria-hidden />
						</button>
					) : null}
				</div>
			</DialogContent>
		</Dialog>
	)
}

/**
 * The thread's attachments that may be images, in thread order. Each one joins the gallery
 * only after its bytes turn out to be an image (`reportKind`).
 */
export function dmGalleryItemsFromThread(
	messages: ReadonlyArray<{
		fileUrl?: string | null
		content?: string | null
		isDeletedForEveryone?: boolean | null
	}>
): DmGalleryItem[] {
	const items: DmGalleryItem[] = []
	for (const message of messages) {
		if (!message.fileUrl || message.isDeletedForEveryone) continue
		const content = message.content?.trim() ?? ""
		if (parseSecretaryDocumentShare(content)) continue
		const fileObjectId = fileObjectIdFromDmFileUrl(message.fileUrl)
		if (!fileObjectId) continue
		items.push({
			fileObjectId,
			label: content && content !== "Shared a file" ? content : "Attachment",
		})
	}
	return items
}
