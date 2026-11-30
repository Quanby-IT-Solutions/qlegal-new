"use client"

import * as React from "react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { isDmPreviewableImageMime } from "@/features/messages/lib/upload-dm-attachment"

export type DmComposerAttachmentStatus = "idle" | "sending" | "error"

/** Object URL for a local file, revoked when the file changes or the composer unmounts. */
function useLocalObjectUrl(file: File, enabled: boolean): string | null {
	const [url, setUrl] = React.useState<string | null>(null)
	React.useEffect(() => {
		if (!enabled || typeof URL.createObjectURL !== "function") {
			setUrl(null)
			return
		}
		const next = URL.createObjectURL(file)
		setUrl(next)
		return () => URL.revokeObjectURL(next)
	}, [enabled, file])
	return url
}

/**
 * T-013 §4.5: the file waiting in the composer. An image shows an 80×80 thumb (with a send
 * progress bar and an error state); PDF/DOCX keep the name + size chip.
 */
export function DmComposerAttachment({
	file,
	status = "idle",
	onRemove,
}: {
	file: File
	status?: DmComposerAttachmentStatus
	onRemove: () => void
}) {
	const isImage = isDmPreviewableImageMime(file.type)
	const url = useLocalObjectUrl(file, isImage)
	const sizeLabel = `${(file.size / 1024).toFixed(0)} KB`
	const removeButton = (
		<Button
			type="button"
			size="icon"
			variant="ghost"
			className="size-7 shrink-0"
			onClick={onRemove}
			aria-label="Remove attachment"
		>
			<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" aria-hidden />
		</Button>
	)

	if (!isImage) {
		return (
			<div className="mb-2 flex items-center gap-2 rounded-xl border px-3 py-2">
				<p className="min-w-0 flex-1 truncate text-xs font-medium">{file.name}</p>
				<p className="text-muted-foreground shrink-0 text-[0.625rem]">{sizeLabel}</p>
				{removeButton}
			</div>
		)
	}

	return (
		<div
			className={cn(
				"mb-2 flex items-center gap-3 rounded-xl border px-2 py-2",
				status === "error" && "border-red-700 dark:border-red-300"
			)}
		>
			<div className="bg-muted relative size-20 shrink-0 overflow-hidden rounded-lg">
				{url ? (
					// eslint-disable-next-line @next/next/no-img-element -- local preview before upload
					<img src={url} alt="" className="size-20 rounded-lg object-cover" />
				) : null}
				{status === "sending" ? (
					<div
						className="bg-foreground/70 absolute inset-x-0 bottom-0 h-1 overflow-hidden"
						role="progressbar"
						aria-label="Sending image"
					>
						<div className="bg-background h-full w-1/2 motion-safe:animate-pulse" />
					</div>
				) : null}
			</div>
			<div className="min-w-0 flex-1">
				<p className="truncate text-xs font-medium">{file.name}</p>
				{status === "error" ? (
					<p className="text-xs text-red-700 dark:text-red-300" role="alert">
						Couldn&apos;t attach this image.
					</p>
				) : (
					<p className="text-muted-foreground text-[0.625rem]">{sizeLabel}</p>
				)}
			</div>
			{removeButton}
		</div>
	)
}
