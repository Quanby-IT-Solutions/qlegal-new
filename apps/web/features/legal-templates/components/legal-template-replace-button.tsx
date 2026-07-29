"use client"

import * as React from "react"
import { Upload04Icon } from "@hugeicons/core-free-icons"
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
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	uploadLegalTemplateFile,
	useRegisterLegalTemplateUploadMutation,
	useValidateLegalTemplateUploadMutation,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { DocxPlaceholderPrepDialog } from "@/features/legal-templates/components/docx-placeholder-prep-dialog"
import { LegalTemplateFieldConfigDialog } from "@/features/legal-templates/components/legal-template-field-config-dialog"
import type { TemplateId } from "@/features/legal-templates/types"

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const DOCX_ACCEPT = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"

type RegisteredTemplateForm = {
	id: string
	upload?: { id: string }
}

type UploadValidation = {
	validationStatus: "pending" | "valid" | "invalid"
	detectedPlaceholderKeys: string[]
}

function isDocxFile(file: File) {
	if (file.type) return file.type === DOCX_CONTENT_TYPE
	return file.name.toLowerCase().endsWith(".docx")
}

export function LegalTemplateReplaceButton({
	builtInTemplateId,
	templateName,
}: {
	builtInTemplateId: TemplateId
	templateName: string
}) {
	const [open, setOpen] = React.useState(false)
	const [sourceFile, setSourceFile] = React.useState<File | null>(null)
	const [preparedFile, setPreparedFile] = React.useState<File | null>(null)
	const [prepOpen, setPrepOpen] = React.useState(false)
	const [validationError, setValidationError] = React.useState<string | null>(null)
	const [isUploading, setIsUploading] = React.useState(false)
	const [fieldConfig, setFieldConfig] = React.useState<{
		formId: string
		placeholderKeys: string[]
	} | null>(null)
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)
	const registerUpload = useRegisterLegalTemplateUploadMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: {
			templateId: TemplateId
			title: string
			fileObjectId: string
			fileName: string
			contentType: string
			sizeBytes: number
			activateAfterValidation: boolean
		}) => Promise<RegisteredTemplateForm>
	}
	const validateUpload = useValidateLegalTemplateUploadMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: { uploadId: string }) => Promise<UploadValidation>
	}
	const isSubmitting = isUploading || registerUpload.isPending || validateUpload.isPending
	const profileQuery = useAuthProfileMeQuery()
	const isEnp = profileQuery.data?.role === "enp"

	function resetForm() {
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
		if (!sourceFile) {
			toast.error("Choose a DOCX template file.")
			return
		}
		if (!isDocxFile(sourceFile)) {
			const message = "Fillable replacement templates require a DOCX template file."
			setValidationError(message)
			toast.error(message)
			return
		}
		if (!preparedFile) {
			toast.error("Prepare the DOCX placeholders before uploading.")
			return
		}

		setValidationError(null)
		setIsUploading(true)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(preparedFile)
			const form = await registerUpload.mutateAsync({
				templateId: builtInTemplateId,
				title: templateName,
				fileObjectId,
				fileName: preparedFile.name,
				contentType: preparedFile.type,
				sizeBytes: preparedFile.size,
				activateAfterValidation: true,
			})
			const uploadId = form.upload?.id
			if (!uploadId) throw new Error("Replacement template upload was not registered.")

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
			const message = error instanceof Error ? error.message : "Template replacement failed."
			setValidationError(message)
			toast.error(message)
		} finally {
			setIsUploading(false)
		}
	}

	if (!isEnp) return null

	return (
		<>
			<Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
				<HugeiconsIcon icon={Upload04Icon} className="size-4" />
				Replace template
			</Button>

			<Dialog open={open} onOpenChange={handleOpenChange}>
				<DialogContent className="sm:max-w-lg" showCloseButton={!isSubmitting}>
					<form aria-label="Replace template upload" onSubmit={handleSubmit} className="grid gap-5">
						<DialogHeader>
							<DialogTitle>Replace Template</DialogTitle>
							<DialogDescription>
								Upload a DOCX template with placeholders for {templateName}.
							</DialogDescription>
						</DialogHeader>

						<div className="grid gap-2">
							<Label htmlFor={`legal-template-replace-file-${builtInTemplateId}`}>
								DOCX template
							</Label>
							<Input
								ref={fileInputRef}
								id={`legal-template-replace-file-${builtInTemplateId}`}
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
											? "Fillable replacement templates require a DOCX template file."
											: null
									)
								}}
							/>
							<p className="text-muted-foreground text-xs">
								{preparedFile?.name ?? sourceFile?.name ?? "No file selected"}
							</p>
							{validationError ? (
								<p className="text-destructive text-xs">{validationError}</p>
							) : null}
						</div>

						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={isSubmitting}
								onClick={() => handleOpenChange(false)}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={isSubmitting || !preparedFile}>
								<HugeiconsIcon icon={Upload04Icon} className="size-4" />
								{isSubmitting ? "Uploading..." : "Replace template"}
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
