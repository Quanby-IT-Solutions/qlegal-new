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
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { MEETING_DOCUMENT_TYPE_PRESETS } from "@/features/appointments/lib/meeting-document-types"
import type { NotarizationType } from "@/features/quicksign/lib/fixtures"
import { validateMeetingDocumentFile } from "@/features/appointments/lib/upload-appointment-file"

const CUSTOM_TYPE_VALUE = "__custom__"

interface UploadDocumentModalProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	isSubmitting: boolean
	onSubmit: (payload: {
		file: File
		documentName: string
		documentType: string
	}) => void | Promise<void>
}

export function UploadDocumentModal({
	open,
	onOpenChange,
	isSubmitting,
	onSubmit,
}: UploadDocumentModalProps) {
	const [file, setFile] = React.useState<File | null>(null)
	const [documentName, setDocumentName] = React.useState("")
	const [typeSelection, setTypeSelection] = React.useState<
		NotarizationType | typeof CUSTOM_TYPE_VALUE
	>("acknowledgment")
	const [customType, setCustomType] = React.useState("")
	const [fileError, setFileError] = React.useState<string | null>(null)
	const [formError, setFormError] = React.useState<string | null>(null)
	const inputRef = React.useRef<HTMLInputElement>(null)

	function resetForm() {
		setFile(null)
		setDocumentName("")
		setTypeSelection("acknowledgment")
		setCustomType("")
		setFileError(null)
		setFormError(null)
	}

	React.useEffect(() => {
		if (!open) resetForm()
	}, [open])

	function applyFile(next: File | null) {
		setFileError(null)
		if (!next) {
			setFile(null)
			return
		}
		const err = validateMeetingDocumentFile(next)
		if (err) {
			setFileError(err)
			setFile(null)
			return
		}
		setFile(next)
		if (!documentName.trim()) {
			const base = next.name.replace(/\.(pdf|docx)$/i, "")
			setDocumentName(base)
		}
	}

	function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		applyFile(e.target.files?.[0] ?? null)
	}

	function handleDrop(e: React.DragEvent) {
		e.preventDefault()
		applyFile(e.dataTransfer.files?.[0] ?? null)
	}

	function resolvedDocumentType(): string | null {
		if (typeSelection === CUSTOM_TYPE_VALUE) {
			const trimmed = customType.trim()
			return trimmed.length > 0 ? trimmed : null
		}
		return typeSelection
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		setFormError(null)
		if (!file) {
			setFileError("Select a document file to upload.")
			return
		}
		const name = documentName.trim()
		if (!name) {
			setFormError("Enter a document name.")
			return
		}
		const docType = resolvedDocumentType()
		if (!docType) {
			setFormError("Enter a custom document type or choose a preset.")
			return
		}
		await onSubmit({ file, documentName: name, documentType: docType })
	}

	const canSubmit =
		Boolean(file) &&
		documentName.trim().length > 0 &&
		Boolean(resolvedDocumentType()) &&
		!fileError &&
		!isSubmitting

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-lg">
				<DialogHeader>
					<DialogTitle>Upload document</DialogTitle>
					<DialogDescription>
						Add an instrument for this session. Participants will see it in the Docs panel.
					</DialogDescription>
				</DialogHeader>

				<form className="space-y-4" onSubmit={e => void handleSubmit(e)}>
					<div className="space-y-1.5">
						<Label>Document file</Label>
						<div
							role="button"
							tabIndex={0}
							onKeyDown={e => {
								if (e.key === "Enter" || e.key === " ") inputRef.current?.click()
							}}
							onClick={() => inputRef.current?.click()}
							onDragOver={e => e.preventDefault()}
							onDrop={handleDrop}
							className={cn(
								"border-border hover:bg-muted/40 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors",
								file && "border-primary/40 bg-muted/30"
							)}
						>
							<p className="text-sm font-medium">
								{file ? file.name : "Click or drag a file here"}
							</p>
							<p className="text-muted-foreground mt-1 text-xs">
								PDF only — max 20MB (DocOnChain project)
							</p>
							{file ? (
								<p className="text-muted-foreground mt-2 text-xs">
									{(file.size / (1024 * 1024)).toFixed(2)} MB
								</p>
							) : null}
						</div>
						<input
							ref={inputRef}
							type="file"
							accept=".pdf,application/pdf"
							className="sr-only"
							onChange={handleFileInputChange}
						/>
						{fileError ? (
							<p className="text-destructive text-xs" role="alert">
								{fileError}
							</p>
						) : null}
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="meeting-doc-name">Document name</Label>
						<Input
							id="meeting-doc-name"
							placeholder="e.g. Deed of Sale"
							value={documentName}
							onChange={e => setDocumentName(e.target.value)}
							autoComplete="off"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="meeting-doc-type">Notarization type</Label>
						<Select
							value={typeSelection}
							onValueChange={v =>
								setTypeSelection(v as NotarizationType | typeof CUSTOM_TYPE_VALUE)
							}
						>
							<SelectTrigger id="meeting-doc-type">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{MEETING_DOCUMENT_TYPE_PRESETS.map(o => (
									<SelectItem key={o.value} value={o.value}>
										{o.label}
									</SelectItem>
								))}
								<SelectItem value={CUSTOM_TYPE_VALUE}>Custom type…</SelectItem>
							</SelectContent>
						</Select>
						{typeSelection === CUSTOM_TYPE_VALUE ? (
							<Input
								placeholder="Enter custom document type"
								value={customType}
								onChange={e => setCustomType(e.target.value)}
								autoComplete="off"
							/>
						) : null}
					</div>

					{formError ? (
						<p className="text-destructive text-xs" role="alert">
							{formError}
						</p>
					) : null}

					<DialogFooter className="gap-2 sm:gap-0">
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={isSubmitting}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit}>
							{isSubmitting ? <Spinner className="mr-2" /> : null}
							Upload
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
