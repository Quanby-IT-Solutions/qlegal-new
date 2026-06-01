"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	downloadSessionChargesCsv,
	downloadSessionChargesPdf,
	type SessionChargesExportInput,
} from "@/features/appointments/lib/export-session-charges"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export function SessionChargesExportButtons({
	exportInput,
	size = "sm",
	className,
	onPointerDown,
}: {
	exportInput: SessionChargesExportInput
	size?: "sm" | "xs"
	className?: string
	/** Stop collapsible trigger from toggling when clicking export. */
	onPointerDown?: (e: React.PointerEvent) => void
}) {
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)

	async function handlePdf() {
		setExporting("pdf")
		try {
			await downloadSessionChargesPdf(exportInput)
			toast.success("Payment receipt downloaded.")
		} catch {
			toast.error("Could not generate PDF.")
		} finally {
			setExporting(null)
		}
	}

	function handleCsv() {
		setExporting("csv")
		try {
			downloadSessionChargesCsv(exportInput)
			toast.success("Session charges CSV downloaded.")
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setExporting(null)
		}
	}

	return (
		<div
			className={cn("flex shrink-0 items-center gap-1", className)}
			onPointerDown={onPointerDown}
			role="presentation"
		>
			<Button
				type="button"
				variant="outline"
				size={size}
				disabled={exporting !== null}
				onClick={() => handleCsv()}
			>
				{exporting === "csv" ? "…" : "CSV"}
			</Button>
			<Button
				type="button"
				variant="outline"
				size={size}
				disabled={exporting !== null}
				onClick={() => void handlePdf()}
			>
				{exporting === "pdf" ? "…" : "PDF"}
			</Button>
		</div>
	)
}
