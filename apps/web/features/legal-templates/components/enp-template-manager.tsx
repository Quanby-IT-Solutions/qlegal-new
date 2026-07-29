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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import {
	uploadLegalTemplateFile,
	useRegisterLegalTemplateUploadMutation,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { DocxPlaceholderPrepDialog } from "@/features/legal-templates/components/docx-placeholder-prep-dialog"
import { LegalFormCreateDialog } from "@/features/legal-templates/components/legal-form-create-dialog"
import { LEGAL_TEMPLATES, type TemplateId } from "@/features/legal-templates/types"

const LEGAL_TEMPLATE_ACCEPT =
	".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const FIRST_LEGAL_TEMPLATE = LEGAL_TEMPLATES[0]!

type RegisterTemplateUploadInput = {
	templateId: TemplateId
	title: string
	description: string
	fileObjectId: string
	fileName: string
	contentType: string
	sizeBytes: number
}

function inferContentType(file: File): string {
	if (file.type) return file.type
	return file.name.toLowerCase().endsWith(".docx") ? DOCX_CONTENT_TYPE : "application/pdf"
}

function isDocxFile(file: File) {
	return inferContentType(file) === DOCX_CONTENT_TYPE
}

export function EnpTemplateManager() {
	const [overrideOpen, setOverrideOpen] = React.useState(false)
	const [selectedTemplateId, setSelectedTemplateId] = React.useState<TemplateId>(
		FIRST_LEGAL_TEMPLATE.id
	)
	const [file, setFile] = React.useState<File | null>(null)
	const [preparedFile, setPreparedFile] = React.useState<File | null>(null)
	const [prepOpen, setPrepOpen] = React.useState(false)
	const [isUploading, setIsUploading] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)
	const registerUpload = useRegisterLegalTemplateUploadMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: RegisterTemplateUploadInput) => Promise<unknown>
	}
	const selectedTemplate =
		LEGAL_TEMPLATES.find(template => template.id === selectedTemplateId) ?? FIRST_LEGAL_TEMPLATE
	const isPending = isUploading || registerUpload.isPending

	function resetOverrideForm() {
		setSelectedTemplateId(FIRST_LEGAL_TEMPLATE.id)
		setFile(null)
		setPreparedFile(null)
		setPrepOpen(false)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	function handleOverrideOpenChange(open: boolean) {
		setOverrideOpen(open)
		if (!open) resetOverrideForm()
	}

	async function handleOverrideSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!file) {
			toast.error("Choose a PDF or DOCX template file.")
			return
		}
		const uploadFile = isDocxFile(file) ? preparedFile : file
		if (!uploadFile) {
			toast.error("Prepare the DOCX placeholders before uploading.")
			return
		}

		setIsUploading(true)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(uploadFile)
			await registerUpload.mutateAsync({
				templateId: selectedTemplateId,
				title: selectedTemplate.title,
				description: selectedTemplate.description,
				fileObjectId,
				fileName: uploadFile.name,
				contentType: inferContentType(uploadFile),
				sizeBytes: uploadFile.size,
			})
			toast.success(`Uploaded template for ${selectedTemplate.title}.`)
			handleOverrideOpenChange(false)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Template upload failed.")
		} finally {
			setIsUploading(false)
		}
	}

	return (
		<>
			<div className="flex items-center gap-2">
				<LegalFormCreateDialog />
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								type="button"
								size="icon"
								variant="outline"
								aria-label="Upload template override"
								onClick={() => setOverrideOpen(true)}
							/>
						}
					>
						<HugeiconsIcon icon={Upload04Icon} className="size-4" />
					</TooltipTrigger>
					<TooltipContent>Upload template override</TooltipContent>
				</Tooltip>
			</div>

			<Dialog open={overrideOpen} onOpenChange={handleOverrideOpenChange}>
				<DialogContent className="sm:max-w-lg" showCloseButton={!isPending}>
					<form onSubmit={handleOverrideSubmit} className="grid gap-5">
						<DialogHeader>
							<DialogTitle>Upload Template Override</DialogTitle>
							<DialogDescription>
								Replace the private template used for an existing legal form.
							</DialogDescription>
						</DialogHeader>

						<div className="grid gap-4">
							<div className="grid gap-2">
								<Label htmlFor="legal-template-override-form">Legal form</Label>
								<Select
									value={selectedTemplateId}
									onValueChange={value => setSelectedTemplateId(value as TemplateId)}
									disabled={isPending}
								>
									<SelectTrigger id="legal-template-override-form" className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{LEGAL_TEMPLATES.map(template => (
											<SelectItem key={template.id} value={template.id}>
												{template.title}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>

							<div className="grid gap-2">
								<Label htmlFor="legal-template-override-file">Template file</Label>
								<Input
									ref={fileInputRef}
									id="legal-template-override-file"
									type="file"
									accept={LEGAL_TEMPLATE_ACCEPT}
									disabled={isPending}
									onChange={event => {
										const selectedFile = event.target.files?.[0] ?? null
										setFile(selectedFile)
										setPreparedFile(null)
										setPrepOpen(Boolean(selectedFile && isDocxFile(selectedFile)))
									}}
								/>
								<p className="text-muted-foreground text-xs">
									{preparedFile?.name ?? file?.name ?? "No file selected"}
								</p>
							</div>
						</div>

						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={isPending}
								onClick={() => handleOverrideOpenChange(false)}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={isPending || !file || (isDocxFile(file) && !preparedFile)}
							>
								<HugeiconsIcon icon={Upload04Icon} className="size-4" />
								{isPending ? "Uploading..." : "Upload template"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<DocxPlaceholderPrepDialog
				open={prepOpen}
				file={file}
				onPrepared={nextFile => {
					setPreparedFile(nextFile)
					setPrepOpen(false)
				}}
				onCancel={() => setPrepOpen(false)}
			/>
		</>
	)
}
