"use client"

import * as React from "react"
import { Add01Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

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
} from "@/features/legal-templates/api/legal-templates.hooks"
import { LEGAL_TEMPLATES, type TemplateId } from "@/features/legal-templates/types"

const LEGAL_TEMPLATE_ACCEPT =
	".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const FIRST_LEGAL_TEMPLATE = LEGAL_TEMPLATES[0]!

function inferContentType(file: File): string {
	if (file.type) return file.type
	return file.name.toLowerCase().endsWith(".docx") ? DOCX_CONTENT_TYPE : "application/pdf"
}

function selectedFileName(file: File | null) {
	return file ? file.name : "No file selected"
}

export function EnpTemplateManager() {
	const [selectedTemplateId, setSelectedTemplateId] = React.useState<TemplateId>(
		FIRST_LEGAL_TEMPLATE.id
	)
	const [builtInFile, setBuiltInFile] = React.useState<File | null>(null)
	const [customTitle, setCustomTitle] = React.useState("")
	const [customDescription, setCustomDescription] = React.useState("")
	const [customFile, setCustomFile] = React.useState<File | null>(null)
	const [builtInUploading, setBuiltInUploading] = React.useState(false)
	const [customUploading, setCustomUploading] = React.useState(false)
	const builtInInputRef = React.useRef<HTMLInputElement | null>(null)
	const customInputRef = React.useRef<HTMLInputElement | null>(null)
	const registerUpload = useRegisterLegalTemplateUploadMutation()
	const createCustomForm = useCreateCustomLegalTemplateFormMutation()
	const selectedTemplate =
		LEGAL_TEMPLATES.find(template => template.id === selectedTemplateId) ?? FIRST_LEGAL_TEMPLATE
	const builtInPending = builtInUploading || registerUpload.isPending
	const customPending = customUploading || createCustomForm.isPending

	async function handleBuiltInSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!builtInFile) {
			toast.error("Choose a PDF or DOCX template file.")
			return
		}

		setBuiltInUploading(true)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(builtInFile)
			await registerUpload.mutateAsync({
				templateId: selectedTemplateId,
				title: selectedTemplate.title,
				description: selectedTemplate.description,
				fileObjectId,
				fileName: builtInFile.name,
				contentType: inferContentType(builtInFile),
				sizeBytes: builtInFile.size,
			})
			toast.success(`Uploaded template for ${selectedTemplate.title}.`)
			setBuiltInFile(null)
			if (builtInInputRef.current) builtInInputRef.current.value = ""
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
		if (!customFile) {
			toast.error("Choose a PDF or DOCX template file.")
			return
		}

		setCustomUploading(true)
		try {
			const { fileObjectId } = await uploadLegalTemplateFile(customFile)
			await createCustomForm.mutateAsync({
				title,
				description: description || null,
				fileObjectId,
				fileName: customFile.name,
				contentType: inferContentType(customFile),
				sizeBytes: customFile.size,
			})
			toast.success(`Created ${title}.`)
			setCustomTitle("")
			setCustomDescription("")
			setCustomFile(null)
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
									{LEGAL_TEMPLATES.map(template => (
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
								onChange={event => setBuiltInFile(event.target.files?.[0] ?? null)}
							/>
							<p className="text-muted-foreground text-xs">{selectedFileName(builtInFile)}</p>
						</div>

						<Button type="submit" disabled={builtInPending || !builtInFile}>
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
									Create a new reusable form backed by an uploaded template.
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
								onChange={event => setCustomFile(event.target.files?.[0] ?? null)}
							/>
							<p className="text-muted-foreground text-xs">{selectedFileName(customFile)}</p>
						</div>

						<Button type="submit" disabled={customPending || !customTitle.trim() || !customFile}>
							<HugeiconsIcon icon={Add01Icon} className="size-4" />
							{customPending ? "Creating..." : "Create custom form"}
						</Button>
					</form>
				</div>
			</CardContent>
		</Card>
	)
}
