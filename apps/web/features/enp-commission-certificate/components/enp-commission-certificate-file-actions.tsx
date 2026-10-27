"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	downloadCommissionApplicationFile,
	openCommissionApplicationFile,
} from "@/features/enp-commission-application/lib/commission-application-file-actions"

export function EnpCommissionCertificateFileActions({ fileObjectId }: { fileObjectId: string }) {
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

	return (
		<div className="flex flex-wrap gap-2">
			<Button
				type="button"
				variant="outline"
				onClick={() => void run("view")}
				disabled={busy !== null}
			>
				{busy === "view" ? "Opening…" : "View"}
			</Button>
			<Button
				type="button"
				variant="outline"
				onClick={() => void run("download")}
				disabled={busy !== null}
			>
				{busy === "download" ? "Downloading…" : "Download"}
			</Button>
		</div>
	)
}
