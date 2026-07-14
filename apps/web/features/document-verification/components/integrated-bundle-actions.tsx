"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"

type IntegratedBundleActionsProps = {
	viewHref: string
	downloadHref: string
	downloadName: string
	disabled?: boolean
	className?: string
}

const title = "Integrated PDF with notarized document, transaction audit trail, and notarial certificate"

export function IntegratedBundleActions({
	viewHref,
	downloadHref,
	downloadName,
	disabled,
	className,
}: IntegratedBundleActionsProps) {
	const [busy, setBusy] = React.useState<"view" | "download" | null>(null)

	async function handleView() {
		setBusy("view")
		try {
			await viewNotarizedPdfFromApiUrl(viewHref, { bypassCache: true })
		} catch (e) {
			const message = notarizedPdfOpenErrorMessage(e)
			if (message) toast.error(message)
		} finally {
			setBusy(null)
		}
	}

	async function handleDownload() {
		setBusy("download")
		try {
			await downloadNotarizedPdfFromApiUrl(downloadHref, downloadName, { bypassCache: true })
		} catch (e) {
			const message = notarizedPdfOpenErrorMessage(e)
			if (message) toast.error(message)
		} finally {
			setBusy(null)
		}
	}

	return (
		<div className={cn("flex flex-wrap gap-2", className)}>
			<Button
				type="button"
				size="sm"
				variant="secondary"
				title={title}
				disabled={disabled || busy !== null}
				onClick={() => void handleView()}
			>
				{busy === "view" ? "Loading bundle..." : "View bundle"}
			</Button>
			<Button
				type="button"
				size="sm"
				variant="outline"
				title={title}
				disabled={disabled || busy !== null}
				onClick={() => void handleDownload()}
			>
				{busy === "download" ? "Downloading..." : "Download bundle"}
			</Button>
		</div>
	)
}
