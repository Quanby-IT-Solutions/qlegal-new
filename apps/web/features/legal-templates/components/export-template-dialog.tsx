"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"

type ExportFormat = "docx" | "pdf"

export function ExportTemplateDialog({
	open,
	onOpenChange,
	onExport,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onExport: (format: ExportFormat) => Promise<void>
}) {
	const [format, setFormat] = React.useState<ExportFormat>("docx")
	const [isExporting, setIsExporting] = React.useState(false)

	React.useEffect(() => {
		if (open) {
			setFormat("docx")
			setIsExporting(false)
		}
	}, [open])

	async function handleExport() {
		setIsExporting(true)
		try {
			await onExport(format)
			onOpenChange(false)
		} catch {
			// The caller reports the export failure and the dialog remains open for correction or retry.
		} finally {
			setIsExporting(false)
		}
	}

	return (
		<Dialog
			open={open}
			disablePointerDismissal={isExporting}
			onOpenChange={nextOpen => {
				if (!isExporting || nextOpen) onOpenChange(nextOpen)
			}}
		>
			<DialogContent showCloseButton={!isExporting}>
				<DialogHeader>
					<DialogTitle>Export template</DialogTitle>
					<DialogDescription>Choose the document format to download.</DialogDescription>
				</DialogHeader>

				<RadioGroup
					value={format}
					onValueChange={value => setFormat(value as ExportFormat)}
					className="gap-3"
				>
					<div className="flex items-start gap-3 rounded-lg border p-3">
						<RadioGroupItem
							value="docx"
							id="legal-template-format-docx"
							aria-label="DOCX"
							disabled={isExporting}
						/>
						<div className="space-y-1">
							<Label htmlFor="legal-template-format-docx">DOCX</Label>
							<p className="text-muted-foreground text-xs">Editable Microsoft Word document.</p>
						</div>
					</div>
					<div className="flex items-start gap-3 rounded-lg border p-3">
						<RadioGroupItem
							value="pdf"
							id="legal-template-format-pdf"
							aria-label="PDF"
							disabled={isExporting}
						/>
						<div className="space-y-1">
							<Label htmlFor="legal-template-format-pdf">PDF</Label>
							<p className="text-muted-foreground text-xs">Print-ready document.</p>
						</div>
					</div>
				</RadioGroup>

				<DialogFooter className="gap-2 sm:gap-0">
					<Button
						type="button"
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={isExporting}
					>
						Cancel
					</Button>
					<Button type="button" onClick={() => void handleExport()} disabled={isExporting}>
						{isExporting ? "Exporting..." : "Export"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
