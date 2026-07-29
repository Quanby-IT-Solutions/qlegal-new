"use client"

import * as React from "react"
import { Add01Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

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
import { Textarea } from "@/core/components/ui/textarea"
import {
	uploadLegalTemplateFile,
	useCreateCustomLegalTemplateFormMutation,
	useValidateLegalTemplateUploadMutation,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { DocxPlaceholderPrepDialog } from "@/features/legal-templates/components/docx-placeholder-prep-dialog"
import { LegalTemplateFieldConfigDialog } from "@/features/legal-templates/components/legal-template-field-config-dialog"

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const DOCX_ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"

type CreatedCustomForm = {
	id: string
	upload?: { id: string }
}

type UploadValidation = {
	validationStatus: "pending" | "valid" | "invalid"
	detectedPlaceholderKeys: string[]
}

function isDocxFile(file: File) {
	return file.type === DOCX_CONTENT_TYPE || file.name.toLowerCase().endsWith(".docx")
}

export function LegalFormCreateDialog() {
	const [open, setOpen] = React.useState(false)
	const [title, setTitle] = React.useState("")
	const [description, setDescription] = React.useState("")
	const [sourceFile, setSourceFile] = React.useState<File | null>(null)
	const [preparedFile, setPreparedFile] = React.useState<File | null>(null)
	const [prepOpen, setPrepOpen] = React.useState(false)
	const [validationError, setValidationError] = React.useState<string | null>(null)
	const [fieldConfig, setFieldConfig] = React.useState<{
		formId: string
		placeholderKeys: string[]
	} | null>(null)
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)
	const createCustomForm = useCreateCustomLegalTemplateFormMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: {
			title: string
			description: string | null
			fileObjectId: string
			fileName: string
			contentType: string
			sizeBytes: number
		}) => Promise<CreatedCustomForm>
	}
	const validateUpload = useValidateLegalTemplateUploadMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: { uploadId: string }) => Promise<UploadValidation>
	}
	const isSubmitting = createCustomForm.isPending || validateUpload.isPending

	function resetForm() {
		setTitle("")
		setDescription("")
		setSourceFile(null)
		setPreparedFile(null)
		setPrepOpen(false)
		setValidationError(null)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	function handleOpenChange(nextOpen: boolean) {
		setOpen(nextOpen)
		if (!nextOpen) resetForm()
	}

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const trimmedTitle = title.trim()
		const trimmedDescription = description.trim()
		if (!trimmedTitle) {
			toast.error("Enter a legal form name.")
			return
		}
		if (!sourceFile) {
			toast.error("Choose a DOCX template file.")
			return
		}
		if (!isDocxFile(sourceFile)) {
			const message = "Fillable custom forms require a DOCX template file."
			setValidationError(message)
			toast.error(message)
			return
		}
		if (!preparedFile) {
			toast.error("Prepare the DOCX placeholders before uploading.")
			return
		}

		setValidationError(null)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(preparedFile)
			const form = await createCustomForm.mutateAsync({
				title: trimmedTitle,
				description: trimmedDescription || null,
				fileObjectId,
				fileName: preparedFile.name,
				contentType: preparedFile.type,
				sizeBytes: preparedFile.size,
			})
			const uploadId = form.upload?.id
			if (!uploadId) throw new Error("Custom form upload was not registered.")

			const validation = await validateUpload.mutateAsync({ uploadId })
			if (
				validation.validationStatus !== "valid" ||
				validation.detectedPlaceholderKeys.length === 0
			) {
				const message =
					"No fillable placeholders found. Add {{placeholder_key}} tags to the DOCX and try again."
				setValidationError(message)
				toast.error(message)
				return
			}

			setOpen(false)
			resetForm()
			setFieldConfig({ formId: form.id, placeholderKeys: validation.detectedPlaceholderKeys })
		} catch (error) {
			const message = error instanceof Error ? error.message : "Custom form creation failed."
			setValidationError(message)
			toast.error(message)
		}
	}

	return (
		<>
			<Button type="button" onClick={() => setOpen(true)}>
				<HugeiconsIcon icon={Add01Icon} className="size-4" />
				Create New Legal Form
			</Button>

			<Dialog open={open} onOpenChange={handleOpenChange}>
				<DialogContent className="sm:max-w-lg" showCloseButton={!isSubmitting}>
					<form
						aria-label="Create legal form upload"
						onSubmit={handleSubmit}
						className="grid gap-5"
					>
						<DialogHeader>
							<DialogTitle>Create New Legal Form</DialogTitle>
							<DialogDescription>
								Upload a DOCX template with placeholders to create a fillable legal form.
							</DialogDescription>
						</DialogHeader>

						<div className="grid gap-4">
							<div className="grid gap-2">
								<Label htmlFor="legal-form-name">Form name</Label>
								<Input
									id="legal-form-name"
									value={title}
									disabled={isSubmitting}
									onChange={event => setTitle(event.target.value)}
									placeholder="e.g. Client intake affidavit"
								/>
							</div>

							<div className="grid gap-2">
								<Label htmlFor="legal-form-description">Description</Label>
								<Textarea
									id="legal-form-description"
									value={description}
									disabled={isSubmitting}
									onChange={event => setDescription(event.target.value)}
									placeholder="Optional notes for this form"
									rows={3}
								/>
							</div>

							<div className="grid gap-2">
								<Label htmlFor="legal-form-template-file">DOCX template</Label>
								<Input
									ref={fileInputRef}
									id="legal-form-template-file"
									type="file"
									accept={DOCX_ACCEPT}
									disabled={isSubmitting}
									onChange={event => {
										const selectedFile = event.target.files?.[0] ?? null
										setSourceFile(selectedFile)
										setPreparedFile(null)
										setPrepOpen(Boolean(selectedFile && isDocxFile(selectedFile)))
										setValidationError(
											selectedFile && !isDocxFile(selectedFile)
												? "Fillable custom forms require a DOCX template file."
												: null
										)
									}}
								/>
								<p className="text-muted-foreground text-xs">
									{preparedFile?.name ?? sourceFile?.name ?? "No DOCX file selected"}
								</p>
							</div>
						</div>

						{validationError ? (
							<p role="alert" className="text-destructive text-sm">
								{validationError}
							</p>
						) : null}

						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={isSubmitting}
								onClick={() => handleOpenChange(false)}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={isSubmitting || !title.trim() || !preparedFile}>
								<HugeiconsIcon icon={Upload04Icon} className="size-4" />
								{isSubmitting ? "Validating..." : "Create and Configure"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<DocxPlaceholderPrepDialog
				open={prepOpen}
				file={sourceFile}
				onPrepared={file => {
					setPreparedFile(file)
					setPrepOpen(false)
				}}
				onCancel={() => setPrepOpen(false)}
			/>

			<LegalTemplateFieldConfigDialog
				open={fieldConfig !== null}
				onOpenChange={nextOpen => {
					if (!nextOpen) setFieldConfig(null)
				}}
				formId={fieldConfig?.formId ?? null}
				placeholderKeys={fieldConfig?.placeholderKeys ?? []}
			/>
		</>
	)
}
