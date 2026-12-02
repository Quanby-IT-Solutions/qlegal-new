"use client"

import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { useRetryScReupload } from "../api/notarized-revisions.hooks"
import { revisionErrorMessage } from "../lib/revision-errors"
import {
	SC_RECORD_DIFFERS_TOOLTIP,
	scUploadBadge,
	type ScUploadStatus,
} from "../lib/revision-labels"

export function ScUploadBadge({
	scUploadStatus,
	scStatus,
	recordDiffers = false,
}: {
	scUploadStatus: ScUploadStatus
	scStatus: string | null
	/** T-015b: the current copy's act type or wording differs from the synced SC record. */
	recordDiffers?: boolean
}) {
	const badge = scUploadBadge(scUploadStatus, scStatus, recordDiffers)
	if (badge.muted) return <span className="text-muted-foreground text-xs">{badge.label}</span>
	if (badge.warning) return <ScRecordDiffersBadge />
	return <Badge variant={badge.variant}>{badge.label}</Badge>
}

/** Warning treatment (contrast #96): foreground text and icon on the amber wash, not an error. */
export function ScRecordDiffersBadge() {
	return (
		<Badge
			variant="outline"
			title={SC_RECORD_DIFFERS_TOOLTIP}
			className="border-foreground/40 text-foreground bg-amber-500/12"
		>
			<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-3" aria-hidden />
			SC record differs
			<span className="sr-only">. {SC_RECORD_DIFFERS_TOOLTIP}</span>
		</Badge>
	)
}

export function RetryScReuploadButton({
	projectId,
	className,
}: {
	projectId: string
	className?: string
}) {
	const retry = useRetryScReupload()
	return (
		<Button
			type="button"
			size="sm"
			variant="outline"
			className={cn(className)}
			disabled={retry.isPending}
			onClick={() =>
				retry.mutate(
					{ projectId },
					{
						onSuccess: result =>
							result.started
								? toast.success("Supreme Court re-upload started.")
								: toast.message(result.message),
						onError: error => toast.error(revisionErrorMessage(error)),
					}
				)
			}
		>
			{retry.isPending ? "Starting…" : "Retry SC re-upload"}
		</Button>
	)
}
