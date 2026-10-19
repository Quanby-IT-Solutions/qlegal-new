"use client"

import * as React from "react"

import type { ChatbotDocumentUpload } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import {
	useApproveChatbotDocumentUploadMutation,
	useChatbotDocumentPendingQuery,
	useDiscardChatbotDocumentUploadMutation,
	useExtractChatbotDocumentTextMutation,
} from "@/features/admin/api/admin.hooks"

const SECTIONS = [
	"how-it-works",
	"features",
	"verify",
	"compliance",
	"faqs",
	"contact",
	"enp-commission",
	"partners",
	"about",
] as const

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document" as const

type DocumentMimeType = typeof DOCX_MIME | "text/markdown" | "text/plain"

// Contract caps fileBase64 at 8,000,000 chars; base64 inflates raw bytes by 4/3, so this
// is exactly 8,000,000 * 3/4 raw bytes — the inverse of that inflation.
const MAX_FILE_BYTES = 6_000_000

/**
 * Browsers report `.md`/`.txt` MIME types inconsistently (often empty). The file extension
 * is the reliable signal for these three formats, so resolve from the name, not `file.type`.
 */
function resolveMimeTypeFromFileName(name: string): DocumentMimeType | null {
	const lower = name.toLowerCase()
	if (lower.endsWith(".docx")) return DOCX_MIME
	if (lower.endsWith(".md")) return "text/markdown"
	if (lower.endsWith(".txt")) return "text/plain"
	return null
}

function fileToBase64(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const result = reader.result as string
			resolve(result.split(",")[1] ?? "")
		}
		reader.onerror = () => reject(reader.error)
		reader.readAsDataURL(file)
	})
}

function ReviewRow({ upload }: { upload: ChatbotDocumentUpload }) {
	const [section, setSection] = React.useState<(typeof SECTIONS)[number]>("faqs")
	const [heading, setHeading] = React.useState(upload.fileName ?? "")
	const [text, setText] = React.useState(upload.extractedText ?? "")
	const approveMutation = useApproveChatbotDocumentUploadMutation()
	const discardMutation = useDiscardChatbotDocumentUploadMutation()

	return (
		<div className="space-y-3 rounded-lg border p-4">
			<div className="flex items-center justify-between gap-3">
				<p className="text-muted-foreground text-xs">
					{upload.fileName ?? "Untitled upload"} · {upload.sourceType}
				</p>
			</div>
			<div className="grid grid-cols-2 gap-3">
				<Select
					value={section}
					onValueChange={value => setSection(value as (typeof SECTIONS)[number])}
				>
					<SelectTrigger>
						<SelectValue>{section}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{SECTIONS.map(option => (
							<SelectItem key={option} value={option}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Input placeholder="Heading" value={heading} onChange={e => setHeading(e.target.value)} />
			</div>
			<Textarea value={text} onChange={e => setText(e.target.value)} rows={8} />
			<div className="flex justify-end gap-2">
				<Button
					type="button"
					variant="outline"
					disabled={discardMutation.isPending}
					onClick={() => discardMutation.mutate({ id: upload.id })}
				>
					Discard
				</Button>
				<Button
					type="button"
					disabled={approveMutation.isPending || !heading.trim() || !text.trim()}
					onClick={() =>
						approveMutation.mutate({
							id: upload.id,
							section,
							kind: "chunk",
							heading: heading.trim(),
							question: null,
							editedText: text.trim(),
						})
					}
				>
					Approve
				</Button>
			</div>
		</div>
	)
}

export function AdminChatbotDocumentReviewContent() {
	const pendingQuery = useChatbotDocumentPendingQuery()
	const extractMutation = useExtractChatbotDocumentTextMutation()
	const [error, setError] = React.useState<string>()

	async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
		const files = Array.from(event.target.files ?? [])
		event.target.value = ""
		if (files.length === 0) return
		setError(undefined)

		const failures: string[] = []
		for (const file of files) {
			if (file.size > MAX_FILE_BYTES) {
				failures.push(`${file.name}: file is too large (max 6,000,000 bytes).`)
				continue
			}
			const mimeType = resolveMimeTypeFromFileName(file.name)
			if (!mimeType) {
				failures.push(`${file.name}: only .docx, .md, or .txt files are supported.`)
				continue
			}
			try {
				const fileBase64 = await fileToBase64(file)
				await extractMutation.mutateAsync({ fileBase64, mimeType, fileName: file.name })
			} catch (caught) {
				failures.push(
					`${file.name}: ${caught instanceof Error ? caught.message : "could not extract text from this file."}`
				)
			}
		}
		if (failures.length > 0) setError(failures.join("\n"))
	}

	const uploads = pendingQuery.data ?? []

	return (
		<Card>
			<CardHeader className="gap-4">
				<div>
					<CardTitle>Document knowledge intake</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Upload one or more Word, Markdown, or plain text files — extracted text is queued
						here for review before it becomes a knowledge base item.
					</p>
				</div>
				<Input
					type="file"
					accept=".docx,.md,.txt"
					multiple
					onChange={handleFileSelect}
					disabled={extractMutation.isPending}
				/>
				{extractMutation.isPending ? (
					<p className="text-muted-foreground text-sm">Extracting text...</p>
				) : null}
				{error ? <p className="text-destructive text-sm whitespace-pre-line">{error}</p> : null}
			</CardHeader>
			<CardContent className="space-y-4">
				{pendingQuery.isPending ? (
					<p className="text-muted-foreground text-sm">Loading...</p>
				) : uploads.length === 0 ? (
					<p className="text-muted-foreground text-sm">No uploads awaiting review.</p>
				) : (
					uploads.map(upload => <ReviewRow key={upload.id} upload={upload} />)
				)}
			</CardContent>
		</Card>
	)
}
