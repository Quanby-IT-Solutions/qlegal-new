"use client"

import * as React from "react"
import { Download01Icon, EyeIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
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

const bundleTitle =
	"Integrated PDF with notarized document, transaction audit trail, and notarial certificate"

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
		<div className={cn("flex flex-wrap gap-1.5", className)}>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							type="button"
							size="icon-sm"
							variant="secondary"
							aria-label="View integrated bundle"
							disabled={disabled || busy !== null}
							onClick={() => void handleView()}
						/>
					}
				>
					<HugeiconsIcon icon={EyeIcon} className="size-4" strokeWidth={2} />
				</TooltipTrigger>
				<TooltipContent side="top">{busy === "view" ? "Loading..." : bundleTitle}</TooltipContent>
			</Tooltip>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							type="button"
							size="icon-sm"
							variant="outline"
							aria-label="Download integrated bundle"
							disabled={disabled || busy !== null}
							onClick={() => void handleDownload()}
						/>
					}
				>
					<HugeiconsIcon icon={Download01Icon} className="size-4" strokeWidth={2} />
				</TooltipTrigger>
				<TooltipContent side="top">
					{busy === "download" ? "Downloading..." : bundleTitle}
				</TooltipContent>
			</Tooltip>
		</div>
	)
}
