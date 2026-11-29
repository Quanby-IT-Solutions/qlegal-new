"use client"

import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { useRetryScReupload } from "../api/notarized-revisions.hooks"
import { revisionErrorMessage } from "../lib/revision-errors"
import { scUploadBadge, type ScUploadStatus } from "../lib/revision-labels"

export function ScUploadBadge({
	scUploadStatus,
	scStatus,
}: {
	scUploadStatus: ScUploadStatus
	scStatus: string | null
}) {
	const badge = scUploadBadge(scUploadStatus, scStatus)
	if (badge.muted) return <span className="text-muted-foreground text-xs">{badge.label}</span>
	return <Badge variant={badge.variant}>{badge.label}</Badge>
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
