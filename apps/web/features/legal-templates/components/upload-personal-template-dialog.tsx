"use client"

import * as React from "react"
import { CloudUploadIcon, File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	PERSONAL_TEMPLATE_DESCRIPTION_MAX,
	PERSONAL_TEMPLATE_TITLE_MAX,
	type PersonalTemplate,
} from "@repo/contracts"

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
import { cn } from "@/core/lib/utils"
import { useCreatePersonalTemplateMutation } from "@/features/legal-templates/api/personal-templates.hooks"

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const MAX_BYTES = 15 * 1024 * 1024

function docxProblem(file: File): string | null {
	const isDocx = file.type === DOCX_MIME || file.name.toLowerCase().endsWith(".docx")
	if (!isDocx) {
		return file.name.toLowerCase().endsWith(".doc")
			? "Old .doc files aren't supported. Open it in Word and save as .docx."
			: "Choose a Word document (.docx)."
	}
	if (file.size > MAX_BYTES) return "That file is over 15 MB."
	return null
}

/** "Deed_of_Sale-final.docx" → "Deed of Sale-final" */
function titleFromFileName(name: string): string {
	return name
		.replace(/\.docx$/i, "")
		.replace(/[_]+/g, " ")
		.trim()
		.slice(0, PERSONAL_TEMPLATE_TITLE_MAX)
}

function formatSize(bytes: number): string {
	return bytes < 1024 * 1024
		? `${Math.max(1, Math.round(bytes / 1024))} KB`
		: `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Upload a DOCX and turn it into a personal template, then open it in the editor. */
export function UploadPersonalTemplateDialog({
	open,
	onOpenChange,
	onCreated,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onCreated: (template: PersonalTemplate) => void
}) {
	const createMutation = useCreatePersonalTemplateMutation()
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [file, setFile] = React.useState<File | null>(null)
	const [title, setTitle] = React.useState("")
	const [description, setDescription] = React.useState("")
	const [dragging, setDragging] = React.useState(false)
	const [problem, setProblem] = React.useState<string | null>(null)
	const pending = createMutation.isPending

	React.useEffect(() => {
		if (open) return
		setFile(null)
		setTitle("")
		setDescription("")
		setProblem(null)
		setDragging(false)
	}, [open])

	const choose = (next: File | undefined) => {
		if (!next) return
		const issue = docxProblem(next)
		setProblem(issue)
		if (issue) return
		setFile(next)
		setTitle(current => current || titleFromFileName(next.name))
	}

	const submit = async (event: React.FormEvent) => {
		event.preventDefault()
		if (!file || !title.trim()) return
		try {
			const created = await createMutation.mutateAsync({
				title: title.trim(),
				description: description.trim() || null,
				file,
			})
			toast.success(`"${created.title}" is ready to edit.`)
			onOpenChange(false)
			onCreated(created)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not upload the template.")
		}
	}

	return (
		<Dialog open={open} onOpenChange={next => !pending && onOpenChange(next)}>
			<DialogContent className="sm:max-w-lg" showCloseButton={!pending}>
				<form onSubmit={submit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Upload template</DialogTitle>
						<DialogDescription>
							Upload a Word document to edit it here like a word processor. It&apos;s saved to your
							Personal Templates.
						</DialogDescription>
					</DialogHeader>

					<div
						role="button"
						tabIndex={0}
						aria-label="Choose a Word document"
						onClick={() => inputRef.current?.click()}
						onKeyDown={event => {
							if (event.key === "Enter" || event.key === " ") {
								event.preventDefault()
								inputRef.current?.click()
							}
						}}
						onDragOver={event => {
							event.preventDefault()
							setDragging(true)
						}}
						onDragLeave={() => setDragging(false)}
						onDrop={event => {
							event.preventDefault()
							setDragging(false)
							choose(event.dataTransfer.files[0])
						}}
						className={cn(
							"flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
							"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none",
							dragging
								? "border-primary bg-primary/5"
								: "hover:border-primary/50 hover:bg-muted/40",
							problem && "border-destructive/60"
						)}
					>
						{file ? (
							<>
								<HugeiconsIcon icon={File01Icon} className="text-primary size-8" />
								<div className="max-w-full truncate text-sm font-medium">{file.name}</div>
								<div className="text-muted-foreground text-xs">
									{formatSize(file.size)} · Click to choose a different file
								</div>
							</>
						) : (
							<>
								<HugeiconsIcon icon={CloudUploadIcon} className="text-muted-foreground size-8" />
								<div className="text-sm font-medium">Drop a .docx here, or click to browse</div>
								<div className="text-muted-foreground text-xs">
									Word documents only, up to 15 MB
								</div>
							</>
						)}
						<input
							ref={inputRef}
							type="file"
							accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
							className="hidden"
							onChange={event => {
								choose(event.target.files?.[0])
								event.target.value = ""
							}}
						/>
					</div>
					{problem ? <p className="text-destructive -mt-2 text-xs">{problem}</p> : null}

					<div className="space-y-1.5">
						<Label htmlFor="personal-template-title" className="text-xs font-medium">
							Name
						</Label>
						<Input
							id="personal-template-title"
							value={title}
							onChange={event => setTitle(event.target.value)}
							maxLength={PERSONAL_TEMPLATE_TITLE_MAX}
							placeholder="e.g. Deed of Sale — my format"
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="personal-template-description" className="text-xs font-medium">
							Description <span className="text-muted-foreground font-normal">(optional)</span>
						</Label>
						<Textarea
							id="personal-template-description"
							value={description}
							onChange={event => setDescription(event.target.value)}
							maxLength={PERSONAL_TEMPLATE_DESCRIPTION_MAX}
							rows={2}
							placeholder="What you use this document for"
						/>
					</div>
					<p className="text-muted-foreground text-xs">
						Text, headings, bold/italic/underline, lists, tables and images carry over. Word fonts,
						exact spacing, headers/footers and alignment may need touching up after upload.
					</p>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={pending}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!file || !title.trim() || pending}>
							{pending ? "Uploading…" : "Upload and edit"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
