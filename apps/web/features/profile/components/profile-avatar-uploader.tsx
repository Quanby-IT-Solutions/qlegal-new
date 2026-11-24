"use client"

import * as React from "react"
import { Camera01Icon, Delete02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	PROFILE_PHOTO_ACCEPT,
	useRemoveProfilePhotoMutation,
	useUploadProfilePhotoMutation,
	validateProfilePhotoFile,
} from "@/features/profile/api/profile-photo.hooks"

export function profileInitials(name: string, fallback = "QL"): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return fallback
	const first = parts[0]?.[0] ?? ""
	const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : ""
	return `${first}${last}`.toUpperCase()
}

export function ProfileAvatarUploader({
	name,
	avatarUrl,
	className,
	showActions = true,
}: {
	name: string
	avatarUrl: string | null
	/** Size and text classes for the avatar circle, e.g. `size-28 text-3xl`. */
	className?: string
	showActions?: boolean
}) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const upload = useUploadProfilePhotoMutation()
	const remove = useRemoveProfilePhotoMutation()
	const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
	const [imageFailed, setImageFailed] = React.useState(false)
	const busy = upload.isPending || remove.isPending

	React.useEffect(() => {
		setImageFailed(false)
	}, [avatarUrl])

	React.useEffect(() => {
		if (!previewUrl) return
		return () => URL.revokeObjectURL(previewUrl)
	}, [previewUrl])

	const displayUrl = previewUrl ?? (imageFailed ? null : avatarUrl)

	function openPicker() {
		if (busy) return
		inputRef.current?.click()
	}

	function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		event.target.value = ""
		if (!file) return
		const error = validateProfilePhotoFile(file)
		if (error) {
			toast.error(error)
			return
		}
		setPreviewUrl(URL.createObjectURL(file))
		upload.mutate(file, {
			onSuccess: () => toast.success("Profile photo updated"),
			onError: err => {
				toast.error(err instanceof Error ? err.message : "Could not upload photo")
			},
			onSettled: () => setPreviewUrl(null),
		})
	}

	function handleRemove() {
		if (busy) return
		remove.mutate(undefined, {
			onSuccess: () => toast.success("Profile photo removed"),
			onError: err => {
				toast.error(err instanceof Error ? err.message : "Could not remove photo")
			},
		})
	}

	return (
		<div className="flex shrink-0 flex-col items-center gap-2">
			<div className="relative">
				<button
					type="button"
					onClick={openPicker}
					disabled={busy}
					aria-label={avatarUrl ? "Change profile photo" : "Upload profile photo"}
					className={cn(
						"group bg-primary/15 text-primary ring-background focus-visible:ring-ring relative flex size-28 items-center justify-center overflow-hidden rounded-full text-3xl font-semibold shadow-sm ring-4 outline-none focus-visible:ring-offset-2 disabled:cursor-progress",
						className
					)}
				>
					{displayUrl ? (
						<img
							src={displayUrl}
							alt=""
							className="size-full object-cover"
							onError={() => setImageFailed(true)}
						/>
					) : (
						<span aria-hidden>{profileInitials(name)}</span>
					)}
					<span
						aria-hidden
						className={cn(
							"absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-xs font-medium text-white transition-opacity",
							busy
								? "opacity-100"
								: "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
						)}
					>
						{busy ? (
							<Spinner className="size-6 text-white" />
						) : (
							<>
								<HugeiconsIcon icon={Camera01Icon} strokeWidth={1.8} className="size-6" />
								{avatarUrl ? "Change" : "Upload"}
							</>
						)}
					</span>
				</button>
				<span
					aria-hidden
					className="bg-primary text-primary-foreground ring-background pointer-events-none absolute right-1 bottom-1 flex size-8 items-center justify-center rounded-full shadow-md ring-2"
				>
					<HugeiconsIcon icon={Camera01Icon} strokeWidth={2} className="size-4" />
				</span>
				<input
					ref={inputRef}
					type="file"
					accept={PROFILE_PHOTO_ACCEPT}
					className="sr-only"
					tabIndex={-1}
					onChange={handleFileChange}
				/>
			</div>
			{showActions && avatarUrl ? (
				<Button
					type="button"
					variant="ghost"
					size="xs"
					className="text-muted-foreground hover:text-destructive"
					disabled={busy}
					onClick={handleRemove}
				>
					<HugeiconsIcon icon={Delete02Icon} strokeWidth={2} className="size-3.5" />
					Remove photo
				</Button>
			) : null}
		</div>
	)
}
