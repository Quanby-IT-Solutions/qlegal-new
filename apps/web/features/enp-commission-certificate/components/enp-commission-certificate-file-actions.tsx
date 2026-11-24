"use client"

import * as React from "react"
import { Download04FreeIcons, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	downloadCommissionApplicationFile,
	openCommissionApplicationFile,
} from "@/features/enp-commission-application/lib/commission-application-file-actions"

export function EnpCommissionCertificateFileActions({
	fileObjectId,
	className,
	viewClassName,
	downloadClassName,
}: {
	fileObjectId: string
	/** Wrapper classes. Pass `contents` to join a parent button row. */
	className?: string
	/** Visual override for the dashboard flat-accent View button. */
	viewClassName?: string
	/** Visual override for the dashboard flat-accent Download button. */
	downloadClassName?: string
}) {
	const [busy, setBusy] = React.useState<"view" | "download" | null>(null)

	const run = async (action: "view" | "download") => {
		setBusy(action)
		try {
			if (action === "view") {
				await openCommissionApplicationFile(fileObjectId)
			} else {
				await downloadCommissionApplicationFile(
					fileObjectId,
					"supreme-court-commission-certificate"
				)
			}
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Could not load your commission certificate"
			)
		} finally {
			setBusy(null)
		}
	}

	const accent = Boolean(viewClassName || downloadClassName)

	return (
		<div className={cn("flex flex-wrap gap-2", className)}>
			<Button
				type="button"
				variant={viewClassName ? "ghost" : "outline"}
				onClick={() => void run("view")}
				disabled={busy !== null}
				className={viewClassName}
			>
				{accent ? (
					<HugeiconsIcon icon={ViewIcon} className="size-4" strokeWidth={2} aria-hidden />
				) : null}
				{busy === "view" ? "Opening…" : "View"}
			</Button>
			<Button
				type="button"
				variant={downloadClassName ? "ghost" : "outline"}
				onClick={() => void run("download")}
				disabled={busy !== null}
				className={downloadClassName}
			>
				{accent ? (
					<HugeiconsIcon
						icon={Download04FreeIcons}
						className="size-4"
						strokeWidth={2}
						aria-hidden
					/>
				) : null}
				{busy === "download" ? "Downloading…" : "Download"}
			</Button>
		</div>
	)
}
