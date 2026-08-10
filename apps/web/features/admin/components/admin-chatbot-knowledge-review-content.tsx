"use client"

import * as React from "react"

import type { ChatbotOcrUpload } from "@repo/contracts"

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
	useApproveChatbotOcrUploadMutation,
	useChatbotOcrPendingQuery,
	useDiscardChatbotOcrUploadMutation,
	useExtractChatbotOcrTextMutation,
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

// Contract caps imageBase64 at 8,000,000 chars; base64 inflates raw bytes by 4/3, so
// this is exactly 8,000,000 * 3/4 raw bytes — the inverse of that inflation. Check
// before we even read the file.
const MAX_IMAGE_BYTES = 6_000_000

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const result = reader.result as string
			const base64 = result.split(",")[1] ?? ""
			resolve({ base64, mimeType: file.type })
		}
		reader.onerror = () => reject(reader.error)
		reader.readAsDataURL(file)
	})
}

function ReviewRow({ upload }: { upload: ChatbotOcrUpload }) {
	const [section, setSection] = React.useState<(typeof SECTIONS)[number]>("faqs")
	const [heading, setHeading] = React.useState("")
	const [text, setText] = React.useState(upload.extractedText ?? "")
	const approveMutation = useApproveChatbotOcrUploadMutation()
	const discardMutation = useDiscardChatbotOcrUploadMutation()

	return (
		<div className="space-y-3 rounded-lg border p-4">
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
			<Textarea value={text} onChange={e => setText(e.target.value)} rows={6} />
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

export function AdminChatbotKnowledgeReviewContent() {
	const pendingQuery = useChatbotOcrPendingQuery()
	const extractMutation = useExtractChatbotOcrTextMutation()
	const [error, setError] = React.useState<string>()

	async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		event.target.value = ""
		if (!file) return
		setError(undefined)
		if (file.size > MAX_IMAGE_BYTES) {
			setError("Image is too large (max 6,000,000 bytes). Please upload a smaller photo or scan.")
			return
		}
		try {
			const { base64, mimeType } = await fileToBase64(file)
			if (mimeType !== "image/png" && mimeType !== "image/jpeg" && mimeType !== "image/webp") {
				setError("Only PNG, JPEG, or WEBP images are supported.")
				return
			}
			await extractMutation.mutateAsync({ imageBase64: base64, mimeType })
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Could not extract text from this image.")
		}
	}

	const uploads = pendingQuery.data ?? []

	return (
		<Card>
			<CardHeader className="gap-4">
				<div>
					<CardTitle>OCR knowledge intake</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Upload a scanned document or photo — extracted text is queued here for review before it
						becomes a knowledge base item.
					</p>
				</div>
				<Input
					type="file"
					accept="image/png,image/jpeg,image/webp"
					onChange={handleFileSelect}
					disabled={extractMutation.isPending}
				/>
				{extractMutation.isPending ? (
					<p className="text-muted-foreground text-sm">Extracting text...</p>
				) : null}
				{error ? <p className="text-destructive text-sm">{error}</p> : null}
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
