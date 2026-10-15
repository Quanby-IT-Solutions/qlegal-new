"use client"

import * as React from "react"
import { Add01Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { BASIC_DEFAULT_TEMPLATE_IDS, FIRM_DEFAULT_TEMPLATE_IDS } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import {
	uploadLegalTemplateFile,
	useCreateCustomLegalTemplateFormMutation,
	useRegisterLegalTemplateUploadMutation,
	useValidateLegalTemplateUploadMutation,
} from "@/features/legal-templates/api/legal-templates.hooks"
import { DocxPlaceholderPrepDialog } from "@/features/legal-templates/components/docx-placeholder-prep-dialog"
import {
	detectPlaceholderKeys,
	extractDocxText,
} from "@/features/legal-templates/lib/docx-placeholder-editor"
import { LEGAL_TEMPLATES, type TemplateId } from "@/features/legal-templates/types"

const LEGAL_TEMPLATE_ACCEPT =
	".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
/** Only templates shown on the templates page can be replaced with an uploaded version. */
const SHOWN_TEMPLATE_IDS = new Set<TemplateId>([
	...BASIC_DEFAULT_TEMPLATE_IDS,
	...FIRM_DEFAULT_TEMPLATE_IDS,
])
const MANAGEABLE_TEMPLATES = LEGAL_TEMPLATES.filter(template => SHOWN_TEMPLATE_IDS.has(template.id))
const FIRST_LEGAL_TEMPLATE = MANAGEABLE_TEMPLATES[0] ?? LEGAL_TEMPLATES[0]!

function inferContentType(file: File): string {
	if (file.type) return file.type
	return file.name.toLowerCase().endsWith(".docx") ? DOCX_CONTENT_TYPE : "application/pdf"
}

function isDocxFile(file: File) {
	return inferContentType(file) === DOCX_CONTENT_TYPE || file.name.toLowerCase().endsWith(".docx")
}

async function docxHasPlaceholders(file: File) {
	try {
		return detectPlaceholderKeys(await extractDocxText(file)).length > 0
	} catch {
		return false
	}
}

type UploadValidation = {
	validationStatus: "pending" | "valid" | "invalid"
	detectedPlaceholderKeys: string[]
}

function isFillableValidation(validation: UploadValidation) {
	return validation.validationStatus === "valid" && validation.detectedPlaceholderKeys.length > 0
}

export function EnpTemplateManager() {
	const [selectedTemplateId, setSelectedTemplateId] = React.useState<TemplateId>(
		FIRST_LEGAL_TEMPLATE.id
	)
	const [builtInSourceFile, setBuiltInSourceFile] = React.useState<File | null>(null)
	const [builtInPreparedFile, setBuiltInPreparedFile] = React.useState<File | null>(null)
	const [builtInPrepOpen, setBuiltInPrepOpen] = React.useState(false)
	const [customTitle, setCustomTitle] = React.useState("")
	const [customDescription, setCustomDescription] = React.useState("")
	const [customSourceFile, setCustomSourceFile] = React.useState<File | null>(null)
	const [customPreparedFile, setCustomPreparedFile] = React.useState<File | null>(null)
	const [customPrepOpen, setCustomPrepOpen] = React.useState(false)
	const [builtInUploading, setBuiltInUploading] = React.useState(false)
	const [customUploading, setCustomUploading] = React.useState(false)
	const builtInInputRef = React.useRef<HTMLInputElement | null>(null)
	const customInputRef = React.useRef<HTMLInputElement | null>(null)
	const registerUpload = useRegisterLegalTemplateUploadMutation()
	const createCustomForm = useCreateCustomLegalTemplateFormMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: {
			title: string
			description: string | null
			fileObjectId: string
			fileName: string
			contentType: string
			sizeBytes: number
		}) => Promise<{ id: string; upload?: { id: string } }>
	}
	const registerUploadAsync = registerUpload.mutateAsync as (input: {
		templateId: TemplateId
		title: string
		description: string
		fileObjectId: string
		fileName: string
		contentType: string
		sizeBytes: number
		activateAfterValidation?: boolean
	}) => Promise<{ id: string; upload?: { id: string } }>
	const validateUpload = useValidateLegalTemplateUploadMutation() as unknown as {
		isPending: boolean
		mutateAsync: (input: { uploadId: string }) => Promise<UploadValidation>
	}
	const selectedTemplate =
		MANAGEABLE_TEMPLATES.find(template => template.id === selectedTemplateId) ??
		FIRST_LEGAL_TEMPLATE
	const builtInPending = builtInUploading || registerUpload.isPending
	const customPending = customUploading || createCustomForm.isPending || validateUpload.isPending

	async function handleDocxSelected(
		file: File | null,
		setSource: (file: File | null) => void,
		setPrepared: (file: File | null) => void,
		openPrep: () => void
	) {
		setPrepared(null)
		setSource(file)
		if (!file || !isDocxFile(file)) return
		if (await docxHasPlaceholders(file)) {
			setPrepared(file)
			return
		}
		openPrep()
	}

	function resetBuiltInFile() {
		setBuiltInSourceFile(null)
		setBuiltInPreparedFile(null)
		if (builtInInputRef.current) builtInInputRef.current.value = ""
	}

	async function handleBuiltInSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!builtInSourceFile) {
			toast.error("Choose a PDF or DOCX template file.")
			return
		}
		const isDocx = isDocxFile(builtInSourceFile)
		if (isDocx && !builtInPreparedFile) {
			toast.error("Prepare DOCX placeholders before uploading.")
			return
		}

		const uploadFile = builtInPreparedFile ?? builtInSourceFile

		setBuiltInUploading(true)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(uploadFile)
			const form = await registerUploadAsync({
				templateId: selectedTemplateId,
				title: selectedTemplate.title,
				description: selectedTemplate.description,
				fileObjectId,
				fileName: uploadFile.name,
				contentType: inferContentType(uploadFile),
				sizeBytes: uploadFile.size,
				activateAfterValidation: isDocx,
			})

			if (isDocx) {
				const uploadId = form.upload?.id
				if (!uploadId) throw new Error("Template upload was not registered.")
				const validation = await validateUpload.mutateAsync({ uploadId })
				if (!isFillableValidation(validation)) {
					toast.error(
						"No fillable placeholders found. Add {{placeholder_key}} tags to the DOCX and try again."
					)
					return
				}
				toast.success(
					`Uploaded ${selectedTemplate.title}. Open it from Legal Templates to fill in.`
				)
			} else {
				toast.success(
					`Uploaded ${selectedTemplate.title}. PDF templates are stored only and cannot be filled in.`
				)
			}
			resetBuiltInFile()
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Template upload failed.")
		} finally {
			setBuiltInUploading(false)
		}
	}

	async function handleCustomSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const title = customTitle.trim()
		const description = customDescription.trim()
		if (!title) {
			toast.error("Enter a legal form name.")
			return
		}
		if (!customSourceFile) {
			toast.error("Choose a PDF or DOCX template file.")
			return
		}
		if (isDocxFile(customSourceFile) && !customPreparedFile) {
			toast.error("Prepare DOCX placeholders before creating the form.")
			return
		}

		const uploadFile = customPreparedFile ?? customSourceFile

		setCustomUploading(true)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(uploadFile)
			const form = await createCustomForm.mutateAsync({
				title,
				description: description || null,
				fileObjectId,
				fileName: uploadFile.name,
				contentType: inferContentType(uploadFile),
				sizeBytes: uploadFile.size,
			})

			if (isDocxFile(uploadFile)) {
				const uploadId = form.upload?.id
				if (!uploadId) throw new Error("Custom form upload was not registered.")
				const validation = await validateUpload.mutateAsync({ uploadId })
				if (!isFillableValidation(validation)) {
					toast.error(
						"No fillable placeholders found. Add {{placeholder_key}} tags to the DOCX and try again."
					)
					return
				}
				toast.success(`Created and validated ${title} for intake auto-fill.`)
			} else {
				toast.success(
					`Created ${title}. PDF templates cannot be used for enterprise intake auto-fill.`
				)
			}

			setCustomTitle("")
			setCustomDescription("")
			setCustomSourceFile(null)
			setCustomPreparedFile(null)
			if (customInputRef.current) customInputRef.current.value = ""
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Custom form creation failed.")
		} finally {
			setCustomUploading(false)
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<h2>Template Manager</h2>
				</CardTitle>
				<CardDescription>
					Upload private templates for built-in forms or add custom legal forms for your ENP
					workspace.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<div className="grid gap-6 lg:grid-cols-2">
					<form onSubmit={handleBuiltInSubmit} className="space-y-4 rounded-lg border p-4">
						<div className="flex items-start gap-3">
							<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-md">
								<HugeiconsIcon icon={Upload04Icon} className="size-5" />
							</div>
							<div>
								<h3 className="text-sm leading-snug font-semibold">Built-in form upload</h3>
								<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
									Attach your private template to one of the existing legal forms.
								</p>
							</div>
						</div>

						<div className="space-y-2">
							<Label htmlFor="enp-template-built-in-form">Legal form</Label>
							<Select
								value={selectedTemplateId}
								onValueChange={value => setSelectedTemplateId(value as TemplateId)}
								disabled={builtInPending}
							>
								<SelectTrigger id="enp-template-built-in-form" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{MANAGEABLE_TEMPLATES.map(template => (
										<SelectItem key={template.id} value={template.id}>
											{template.title}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						<div className="space-y-2">
							<Label htmlFor="enp-template-built-in-file">Template file</Label>
							<Input
								ref={builtInInputRef}
								id="enp-template-built-in-file"
								type="file"
								accept={LEGAL_TEMPLATE_ACCEPT}
								disabled={builtInPending}
								onChange={event =>
									void handleDocxSelected(
										event.target.files?.[0] ?? null,
										setBuiltInSourceFile,
										setBuiltInPreparedFile,
										() => setBuiltInPrepOpen(true)
									)
								}
							/>
							<p className="text-muted-foreground text-xs">
								{builtInPreparedFile?.name ?? builtInSourceFile?.name ?? "No file selected"}
							</p>
						</div>

						<Button
							type="submit"
							disabled={
								builtInPending ||
								!builtInSourceFile ||
								(isDocxFile(builtInSourceFile) && !builtInPreparedFile)
							}
						>
							<HugeiconsIcon icon={Upload04Icon} className="size-4" />
							{builtInPending ? "Uploading..." : "Upload template"}
						</Button>
					</form>

					<form onSubmit={handleCustomSubmit} className="space-y-4 rounded-lg border p-4">
						<div className="flex items-start gap-3">
							<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-md">
								<HugeiconsIcon icon={Add01Icon} className="size-5" />
							</div>
							<div>
								<h3 className="text-sm leading-snug font-semibold">Custom legal form</h3>
								<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
									DOCX with {"{{placeholders}}"} validates for intake auto-fill. PDF is stored only.
								</p>
							</div>
						</div>

						<div className="space-y-2">
							<Label htmlFor="enp-template-custom-title">Form name</Label>
							<Input
								id="enp-template-custom-title"
								value={customTitle}
								disabled={customPending}
								onChange={event => setCustomTitle(event.target.value)}
								placeholder="e.g. Client intake affidavit"
							/>
						</div>

						<div className="space-y-2">
							<Label htmlFor="enp-template-custom-description">Description</Label>
							<Textarea
								id="enp-template-custom-description"
								value={customDescription}
								disabled={customPending}
								onChange={event => setCustomDescription(event.target.value)}
								placeholder="Optional notes for this form"
								rows={3}
							/>
						</div>

						<div className="space-y-2">
							<Label htmlFor="enp-template-custom-file">Template file</Label>
							<Input
								ref={customInputRef}
								id="enp-template-custom-file"
								type="file"
								accept={LEGAL_TEMPLATE_ACCEPT}
								disabled={customPending}
								onChange={event =>
									void handleDocxSelected(
										event.target.files?.[0] ?? null,
										setCustomSourceFile,
										setCustomPreparedFile,
										() => setCustomPrepOpen(true)
									)
								}
							/>
							<p className="text-muted-foreground text-xs">
								{customPreparedFile?.name ?? customSourceFile?.name ?? "No file selected"}
							</p>
						</div>

						<Button
							type="submit"
							disabled={
								customPending ||
								!customTitle.trim() ||
								!customSourceFile ||
								(Boolean(customSourceFile && isDocxFile(customSourceFile)) && !customPreparedFile)
							}
						>
							<HugeiconsIcon icon={Add01Icon} className="size-4" />
							{customPending ? "Creating…" : "Create custom form"}
						</Button>
					</form>
				</div>
			</CardContent>
			<DocxPlaceholderPrepDialog
				open={builtInPrepOpen}
				file={builtInSourceFile}
				onPrepared={file => {
					setBuiltInPreparedFile(file)
					setBuiltInPrepOpen(false)
				}}
				onCancel={() => {
					setBuiltInPrepOpen(false)
					resetBuiltInFile()
				}}
			/>
			<DocxPlaceholderPrepDialog
				open={customPrepOpen}
				file={customSourceFile}
				onPrepared={file => {
					setCustomPreparedFile(file)
					setCustomPrepOpen(false)
				}}
				onCancel={() => {
					setCustomPrepOpen(false)
					setCustomSourceFile(null)
					setCustomPreparedFile(null)
					if (customInputRef.current) customInputRef.current.value = ""
				}}
			/>
		</Card>
	)
}
