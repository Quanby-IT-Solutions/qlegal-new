"use client"

import * as React from "react"

import type { ChatbotKnowledgeItem } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
	useCreateChatbotKnowledgeItemMutation,
	useUpdateChatbotKnowledgeItemMutation,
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

const KINDS = ["chunk", "quick_answer"] as const

export function AdminChatbotKnowledgeFormDialog({
	open,
	onOpenChange,
	item,
	initialQuestion,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** undefined = create mode */
	item?: ChatbotKnowledgeItem
	/**
	 * Seeds a fresh (create-mode only) item's question/heading from an unanswered
	 * question — see admin-chatbot-unanswered-content.tsx's "Add to knowledge base".
	 */
	initialQuestion?: string
}) {
	const [section, setSection] = React.useState<(typeof SECTIONS)[number]>(item?.section ?? "faqs")
	const [kind, setKind] = React.useState<(typeof KINDS)[number]>(item?.kind ?? "quick_answer")
	const [heading, setHeading] = React.useState(item?.heading ?? initialQuestion ?? "")
	const [question, setQuestion] = React.useState(item?.question ?? initialQuestion ?? "")
	const [answerText, setAnswerText] = React.useState(item?.answerText ?? "")
	const [error, setError] = React.useState<string>()

	React.useEffect(() => {
		if (!open) return
		setSection(item?.section ?? "faqs")
		setKind(item?.kind ?? "quick_answer")
		setHeading(item?.heading ?? initialQuestion ?? "")
		setQuestion(item?.question ?? initialQuestion ?? "")
		setAnswerText(item?.answerText ?? "")
		setError(undefined)
	}, [open, item, initialQuestion])

	const createMutation = useCreateChatbotKnowledgeItemMutation()
	const updateMutation = useUpdateChatbotKnowledgeItemMutation()
	const pending = createMutation.isPending || updateMutation.isPending

	async function handleSubmit(event: React.FormEvent) {
		event.preventDefault()
		setError(undefined)
		const payload = {
			section,
			kind,
			heading: heading.trim(),
			question: question.trim() ? question.trim() : null,
			answerText: answerText.trim(),
		}
		try {
			if (item) {
				await updateMutation.mutateAsync({ id: item.id, ...payload })
			} else {
				await createMutation.mutateAsync(payload)
			}
			onOpenChange(false)
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Could not save this item.")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{item ? "Edit knowledge item" : "Add knowledge item"}</DialogTitle>
				</DialogHeader>
				<form
					onSubmit={handleSubmit}
					className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 py-1"
				>
					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-1.5">
							<label className="text-sm font-medium">Section</label>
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
						</div>
						<div className="space-y-1.5">
							<label className="text-sm font-medium">Kind</label>
							<Select
								value={kind}
								onValueChange={value => setKind(value as (typeof KINDS)[number])}
							>
								<SelectTrigger>
									<SelectValue>{kind}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{KINDS.map(option => (
										<SelectItem key={option} value={option}>
											{option}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<div className="space-y-1.5">
						<label className="text-sm font-medium">Heading</label>
						<Input
							value={heading}
							onChange={e => setHeading(e.target.value)}
							required
							maxLength={200}
						/>
					</div>
					{kind === "quick_answer" ? (
						<div className="space-y-1.5">
							<label className="text-sm font-medium">Question (for matching)</label>
							<Input value={question} onChange={e => setQuestion(e.target.value)} maxLength={300} />
						</div>
					) : null}
					<div className="space-y-1.5">
						<label className="text-sm font-medium">Answer text</label>
						<Textarea
							value={answerText}
							onChange={e => setAnswerText(e.target.value)}
							required
							maxLength={4000}
							rows={6}
						/>
					</div>
					{error ? <p className="text-destructive text-sm">{error}</p> : null}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={pending}>
							{pending ? "Saving..." : "Save"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
