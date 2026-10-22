"use client"

import { useRef, useState } from "react"

import {
	CONTRACT_COPILOT_DISCLAIMER,
	ReviewContractCopilotInputSchema,
	SuggestContractCopilotInputSchema,
	type ContractCopilotFinding,
	type ReviewContractCopilotResult,
	type SuggestContractCopilotResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	useChatContractCopilotMutation,
	useCreateContractDraftStream,
	useReviewContractMutation,
	useReviseContractDraftMutation,
	useSuggestContractRewritesMutation,
	type DraftStreamState,
} from "@/features/contract-copilot/api/contract-copilot.hooks"
import {
	Conversation,
	MessageBubble,
	ThinkingBubble,
} from "@/features/contract-copilot/components/chat/chat-primitives"
import { DocumentPreviewPanel } from "@/features/contract-copilot/components/chat/document-preview-panel"
import { FileUploadButton } from "@/features/contract-copilot/components/chat/prompt-input"
import {
	ReviewResultMessage,
	SuggestResultMessage,
	type SuggestApplyNotice,
} from "@/features/contract-copilot/components/chat/result-messages"
import {
	resolveChatSubmission,
	type ChatCommand,
	type PendingChatAttachment,
	type ResolvedChatSubmission,
} from "@/features/contract-copilot/lib/chat-command-routing"
import { buildChatHistory } from "@/features/contract-copilot/lib/chat-history"

type DraftPreview = {
	id: string
	draftText: string
	clauses: string[]
	missingInfo: string[]
	disclaimer: string
}

type ChatMessage =
	| { id: string; role: "user"; text: string }
	| { id: string; role: "assistant"; kind: "chat"; reply: string; disclaimer: string }
	| { id: string; role: "assistant"; kind: "create"; draft: DraftPreview }
	| {
			id: string
			role: "assistant"
			kind: "suggest"
			result: SuggestContractCopilotResult
			sourceText: string
	  }
	| {
			id: string
			role: "assistant"
			kind: "review"
			result: ReviewContractCopilotResult
			findings: ContractCopilotFinding[]
	  }
	| { id: string; role: "assistant"; kind: "fallback"; text: string; onRetry: () => void }
	| { id: string; role: "assistant"; kind: "help" }

function newId() {
	return Math.random().toString(36).slice(2)
}

function normalizeEvidenceText(value: string) {
	return value.trim().replace(/\s+/g, " ").toLocaleLowerCase()
}

function draftToState(draft: DraftPreview): DraftStreamState {
	return {
		status: "done",
		draftText: draft.draftText,
		clauses: draft.clauses,
		missingInfo: draft.missingInfo,
		disclaimer: draft.disclaimer,
	}
}

const HELP_TEXT =
	"Ask a normal question, or use /create [description], /suggest [clause], or /review [contract text]. Upload a PDF, DOCX, or TXT file to attach context to your next prompt."

const SLASH_COMMANDS = [
	{ name: "create", description: "Draft a new contract from a description" },
	{ name: "suggest", description: "Get 3 rewrite alternatives for a clause" },
	{ name: "review", description: "Find risks and issues in a contract" },
	{ name: "chat", description: "Ask a normal Contract Agent question" },
	{ name: "help", description: "Show available commands" },
] as const

export function ContractCopilotChat() {
	const [messages, setMessages] = useState<ChatMessage[]>([])
	const [currentDraft, setCurrentDraft] = useState<DraftPreview | null>(null)
	const [isPreviewOpen, setIsPreviewOpen] = useState(false)
	const [applyNotices, setApplyNotices] = useState<Record<string, SuggestApplyNotice>>({})
	const [applyingSuggestion, setApplyingSuggestion] = useState<{
		messageId: string
		alternativeText: string
	} | null>(null)
	const [activeCommand, setActiveCommand] = useState<ChatCommand | null>(null)
	const [input, setInput] = useState("")
	const [pendingAttachment, setPendingAttachment] = useState<PendingChatAttachment | null>(null)
	const [sessionAttachment, setSessionAttachment] = useState<PendingChatAttachment | null>(null)
	const [error, setError] = useState<string>()
	const [uploadError, setUploadError] = useState<string>()
	const [pickerIndex, setPickerIndex] = useState(0)
	const textareaRef = useRef<HTMLTextAreaElement>(null)

	const { state: streamState, start: startStream } = useCreateContractDraftStream()
	const chatMutation = useChatContractCopilotMutation()
	const suggestMutation = useSuggestContractRewritesMutation()
	const reviseMutation = useReviseContractDraftMutation()
	const reviewMutation = useReviewContractMutation()

	const isStreaming = streamState.status === "streaming"
	const isPending =
		isStreaming ||
		chatMutation.isPending ||
		suggestMutation.isPending ||
		reviseMutation.isPending ||
		reviewMutation.isPending

	const slashQuery =
		activeCommand === null && input.startsWith("/") && !input.includes(" ")
			? input.slice(1).toLowerCase()
			: null
	const pickerCommands =
		slashQuery !== null ? SLASH_COMMANDS.filter(c => c.name.startsWith(slashQuery)) : []
	const showPicker = pickerCommands.length > 0
	const showPreview = isStreaming || (isPreviewOpen && currentDraft !== null)
	const previewState = isStreaming
		? streamState
		: currentDraft
			? draftToState(currentDraft)
			: ({ status: "idle" } satisfies DraftStreamState)

	function pushUser(text: string) {
		setMessages(curr => [...curr, { id: newId(), role: "user", text }])
	}

	function pushFallback(message: string, onRetry: () => void) {
		setMessages(curr => [
			...curr,
			{ id: newId(), role: "assistant", kind: "fallback", text: message, onRetry },
		])
	}

	async function runChat(
		message: string,
		displayText = message,
		attachments: PendingChatAttachment[] = []
	) {
		if (!message.trim()) {
			setError("Type a message.")
			return
		}
		setError(undefined)
		const history = buildChatHistory(messages, HELP_TEXT)
		pushUser(displayText)
		chatMutation.reset()
		try {
			const result = await chatMutation.mutateAsync({
				message,
				history,
				attachments: attachments.length > 0 ? attachments : undefined,
			})
			setMessages(curr => [
				...curr,
				{
					id: newId(),
					role: "assistant",
					kind: "chat",
					reply: result.reply,
					disclaimer: result.disclaimer,
				},
			])
		} catch (caught) {
			pushFallback(
				caught instanceof Error ? caught.message : "Something went wrong.",
				() => void runChat(message, displayText, attachments)
			)
		}
	}

	async function runCreate(message: string, displayText = message) {
		if (!message.trim()) {
			setError("Describe the contract you need.")
			return
		}
		setError(undefined)
		pushUser(displayText)
		const result = await startStream(message)
		if (result.status === "done") {
			const draft: DraftPreview = {
				id: newId(),
				draftText: result.draftText,
				clauses: result.clauses,
				missingInfo: result.missingInfo,
				disclaimer: result.disclaimer,
			}
			setMessages(curr => [...curr, { id: newId(), role: "assistant", kind: "create", draft }])
			setCurrentDraft(draft)
			setIsPreviewOpen(true)
			return
		}
		pushFallback(result.message, () => void runCreate(message, displayText))
	}

	async function runSuggest(clause: string, displayText = `/suggest ${clause}`) {
		if (!clause.trim()) {
			setError("Paste the clause you want to rewrite.")
			return
		}
		const parsed = SuggestContractCopilotInputSchema.safeParse({
			selectedClauseText: clause,
			intent: "safer",
		})
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message)
			return
		}
		setError(undefined)
		pushUser(displayText)
		suggestMutation.reset()
		try {
			const result = await suggestMutation.mutateAsync(parsed.data)
			const isFallback =
				result.alternatives.length === 3 &&
				result.alternatives.every(alt => alt.text.trim() === clause.trim())
			if (isFallback) {
				pushFallback(
					`${CONTRACT_COPILOT_DISCLAIMER} Could not produce alternatives.`,
					() => void runSuggest(clause, displayText)
				)
				return
			}
			setMessages(curr => [
				...curr,
				{
					id: newId(),
					role: "assistant",
					kind: "suggest",
					result,
					sourceText: parsed.data.selectedClauseText,
				},
			])
		} catch (caught) {
			pushFallback(
				caught instanceof Error ? caught.message : "Something went wrong.",
				() => void runSuggest(clause, displayText)
			)
		}
	}

	async function runReview(text: string, displayText = "Review this contract for risks.") {
		if (!text.trim()) {
			setError("Paste or upload a contract to review.")
			return
		}
		const parsed = ReviewContractCopilotInputSchema.safeParse({ contractText: text })
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message)
			return
		}
		setError(undefined)
		pushUser(displayText)
		reviewMutation.reset()
		try {
			const result = await reviewMutation.mutateAsync(parsed.data)
			const normalizedContract = normalizeEvidenceText(parsed.data.contractText)
			const findings = result.findings.filter(finding => {
				const evidence = normalizeEvidenceText(finding.evidence)
				return evidence.length > 0 && normalizedContract.includes(evidence)
			})
			if (findings.length === 0) {
				pushFallback(
					`${CONTRACT_COPILOT_DISCLAIMER} Could not produce evidence-backed findings.`,
					() => void runReview(text, displayText)
				)
				return
			}
			setMessages(curr => [
				...curr,
				{ id: newId(), role: "assistant", kind: "review", result, findings },
			])
		} catch (caught) {
			pushFallback(
				caught instanceof Error ? caught.message : "Something went wrong.",
				() => void runReview(text, displayText)
			)
		}
	}

	async function runResolvedSubmission(submission: ResolvedChatSubmission) {
		if (submission.command === "chat")
			return runChat(submission.arg, submission.displayText, submission.attachments)
		if (submission.command === "create") return runCreate(submission.arg, submission.displayText)
		if (submission.command === "suggest") return runSuggest(submission.arg, submission.displayText)
		if (submission.command === "review") return runReview(submission.arg, submission.displayText)
		if (submission.command === "help") {
			pushUser(submission.displayText)
			setMessages(curr => [...curr, { id: newId(), role: "assistant", kind: "help" }])
			return
		}
		pushUser(submission.displayText)
		setMessages(curr => [...curr, { id: newId(), role: "assistant", kind: "help" }])
	}

	async function handleApplyAlternative(
		messageId: string,
		sourceText: string,
		alternativeText: string
	) {
		if (!currentDraft || applyingSuggestion) return

		setApplyingSuggestion({ messageId, alternativeText })
		setApplyNotices(curr => {
			const next = { ...curr }
			delete next[messageId]
			return next
		})

		try {
			const result = await reviseMutation.mutateAsync({
				currentDraftText: currentDraft.draftText,
				originalClauseText: sourceText,
				selectedAlternativeText: alternativeText,
			})
			const updatedDraft: DraftPreview = {
				...currentDraft,
				draftText: result.draft,
				clauses: result.clauses,
				missingInfo: result.missingInfo,
				disclaimer: result.disclaimer,
			}
			setCurrentDraft(updatedDraft)
			setIsPreviewOpen(true)
			setMessages(curr =>
				curr.map(message => {
					if (
						message.role === "assistant" &&
						message.kind === "create" &&
						message.draft.id === updatedDraft.id
					) {
						return { ...message, draft: updatedDraft }
					}
					return message
				})
			)
			setApplyNotices(curr => ({
				...curr,
				[messageId]: {
					type: "success",
					text: "Draft regenerated with the selected option.",
				},
			}))
		} catch {
			setApplyNotices(curr => ({
				...curr,
				[messageId]: {
					type: "error",
					text: "Could not regenerate the draft. Please try again.",
				},
			}))
		} finally {
			setApplyingSuggestion(null)
		}
	}

	function handleSubmit() {
		const raw = activeCommand ? `/${activeCommand} ${input}` : input
		const trimmed = raw.trim()
		if (!trimmed || isPending) return
		const submission = resolveChatSubmission(trimmed, pendingAttachment, sessionAttachment)
		setInput("")
		setActiveCommand(null)
		setUploadError(undefined)
		setError(undefined)
		if (submission.consumedPendingAttachment) setPendingAttachment(null)
		void runResolvedSubmission(submission)
	}

	function clearAttachmentContext() {
		setPendingAttachment(null)
		setSessionAttachment(null)
	}

	function selectPickerCommand(cmd: (typeof SLASH_COMMANDS)[number]) {
		setActiveCommand(cmd.name)
		setInput("")
		setPickerIndex(0)
		textareaRef.current?.focus()
	}

	function clearActiveCommand() {
		setInput(activeCommand ? `/${activeCommand} ` : "")
		setActiveCommand(null)
		textareaRef.current?.focus()
	}

	function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
		if (showPicker) {
			if (event.key === "ArrowDown") {
				event.preventDefault()
				setPickerIndex(i => (i + 1) % pickerCommands.length)
				return
			}
			if (event.key === "ArrowUp") {
				event.preventDefault()
				setPickerIndex(i => (i - 1 + pickerCommands.length) % pickerCommands.length)
				return
			}
			if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
				const cmd = pickerCommands[pickerIndex]
				if (cmd) {
					event.preventDefault()
					selectPickerCommand(cmd)
					return
				}
			}
			if (event.key === "Escape") {
				event.preventDefault()
				setInput("")
				return
			}
		}
		if (event.key === "Backspace" && input === "" && activeCommand !== null) {
			event.preventDefault()
			clearActiveCommand()
			return
		}
		if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault()
			handleSubmit()
		}
	}

	const thinkingLabel = chatMutation.isPending
		? "Thinking..."
		: reviseMutation.isPending
			? "Regenerating draft..."
			: reviewMutation.isPending
				? "Reviewing for risks..."
				: "Preparing alternatives..."

	return (
		<div className="flex h-[calc(100vh-13rem)] flex-col gap-3">
			<div
				className={cn(
					"grid min-h-0 flex-1 gap-3",
					showPreview && "lg:grid-cols-[minmax(0,1fr)_minmax(360px,520px)]"
				)}
			>
				<Conversation className="min-h-0">
					{messages.length === 0 && !isPending ? (
						<div className="flex h-full min-h-72 flex-col items-center justify-center gap-3 text-center">
							<div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full text-lg font-semibold">
								CC
							</div>
							<p className="text-base font-medium">Contract Agent</p>
							<p className="text-muted-foreground max-w-sm text-sm">
								Ask a question, describe a contract to draft, paste a clause to improve, or upload a
								document as context. Use <code className="bg-muted rounded px-1">/create</code>,{" "}
								<code className="bg-muted rounded px-1">/suggest</code>, or{" "}
								<code className="bg-muted rounded px-1">/review</code> to be explicit.
							</p>
						</div>
					) : null}

					{messages.map(message => (
						<MessageBubble key={message.id} role={message.role}>
							{message.role === "user" ? (
								<p className="whitespace-pre-wrap">{message.text}</p>
							) : message.kind === "chat" ? (
								<div className="space-y-2">
									<p className="whitespace-pre-wrap">{message.reply}</p>
									<p className="text-muted-foreground border-t pt-2 text-xs">
										{message.disclaimer}
									</p>
								</div>
							) : message.kind === "create" ? (
								<CreatedDraftMessage
									draft={message.draft}
									selected={isPreviewOpen && currentDraft?.id === message.draft.id}
									onOpen={() => {
										setCurrentDraft(message.draft)
										setIsPreviewOpen(true)
									}}
								/>
							) : message.kind === "suggest" ? (
								<SuggestResultMessage
									result={message.result}
									currentDraftText={currentDraft?.draftText ?? null}
									applyNotice={applyNotices[message.id]}
									applyingAlternativeText={
										applyingSuggestion?.messageId === message.id
											? applyingSuggestion.alternativeText
											: null
									}
									onApplyAlternative={alternativeText =>
										void handleApplyAlternative(message.id, message.sourceText, alternativeText)
									}
								/>
							) : message.kind === "review" ? (
								<ReviewResultMessage
									result={message.result}
									findings={message.findings}
									onSuggestRewrite={clause => void runSuggest(clause)}
								/>
							) : message.kind === "help" ? (
								<p className="text-sm">{HELP_TEXT}</p>
							) : (
								<div className="space-y-2">
									<p className="text-sm">{message.text}</p>
									<Button type="button" size="sm" variant="outline" onClick={message.onRetry}>
										Try again
									</Button>
								</div>
							)}
						</MessageBubble>
					))}

					{isStreaming ? <ThinkingBubble label="Drafting contract..." /> : null}

					{chatMutation.isPending ||
					suggestMutation.isPending ||
					reviseMutation.isPending ||
					reviewMutation.isPending ? (
						<ThinkingBubble label={thinkingLabel} />
					) : null}
				</Conversation>

				{showPreview ? (
					<DocumentPreviewPanel
						state={previewState}
						isStreaming={isStreaming}
						canClose={Boolean(currentDraft && !isStreaming)}
						onClose={() => setIsPreviewOpen(false)}
						onReviewDraft={draft => void runReview(draft)}
					/>
				) : null}
			</div>

			<div className="bg-background shrink-0 rounded-lg border p-3 shadow-sm">
				{error ? <p className="text-destructive mb-2 text-sm">{error}</p> : null}
				{uploadError ? <p className="text-destructive mb-2 text-sm">{uploadError}</p> : null}
				{pendingAttachment ? (
					<div className="bg-muted text-muted-foreground mb-2 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs">
						<span className="truncate">
							Attached{" "}
							<span className="text-foreground font-medium">{pendingAttachment.fileName}</span>
						</span>
						<button
							type="button"
							className="hover:text-foreground shrink-0 font-medium"
							onClick={clearAttachmentContext}
						>
							Remove
						</button>
					</div>
				) : sessionAttachment ? (
					<div className="border-border text-muted-foreground mb-2 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs">
						<span className="truncate">
							Using context from{" "}
							<span className="text-foreground font-medium">{sessionAttachment.fileName}</span>
						</span>
						<button
							type="button"
							className="hover:text-foreground shrink-0 font-medium"
							onClick={clearAttachmentContext}
						>
							Clear
						</button>
					</div>
				) : null}
				<form
					onSubmit={e => {
						e.preventDefault()
						handleSubmit()
					}}
					className="flex items-end gap-2"
				>
					<FileUploadButton
						disabled={isPending}
						onExtracted={(text, fileName) => {
							setUploadError(undefined)
							setError(undefined)
							setPendingAttachment({ fileName, text })
							setSessionAttachment({ fileName, text })
						}}
						onError={msg => setUploadError(msg)}
					/>
					<div className="relative flex-1">
						{showPicker && (
							<div className="bg-background border-border absolute bottom-full left-0 z-50 mb-1 w-full min-w-56 overflow-hidden rounded-lg border shadow-lg">
								<p className="text-muted-foreground px-3 pt-2 pb-1 text-[0.6875rem] font-medium tracking-wide uppercase">
									Commands
								</p>
								{pickerCommands.map((cmd, i) => (
									<button
										key={cmd.name}
										type="button"
										onMouseDown={e => {
											e.preventDefault()
											selectPickerCommand(cmd)
										}}
										onMouseEnter={() => setPickerIndex(i)}
										className={cn(
											"flex w-full items-start gap-3 px-3 py-2 text-left transition-colors",
											i === pickerIndex ? "bg-muted" : "hover:bg-muted/60"
										)}
									>
										<span className="bg-primary/10 text-primary mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-xs font-semibold">
											/{cmd.name}
										</span>
										<span className="text-muted-foreground text-sm">{cmd.description}</span>
									</button>
								))}
							</div>
						)}
						<div
							className={cn(
								"border-input focus-within:border-ring focus-within:ring-ring/50 flex max-h-40 min-h-10 items-start gap-1.5 overflow-y-auto rounded-lg border bg-transparent px-2.5 py-2 transition-colors focus-within:ring-3",
								isPending && "cursor-not-allowed opacity-50"
							)}
						>
							{activeCommand && (
								<span className="bg-primary/10 text-primary mt-px flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs font-semibold">
									/{activeCommand}
									<button
										type="button"
										onMouseDown={e => {
											e.preventDefault()
											clearActiveCommand()
										}}
										className="text-primary/50 hover:text-primary ml-0.5 leading-none"
										aria-label="Remove command"
									>
										x
									</button>
								</span>
							)}
							<textarea
								ref={textareaRef}
								className="placeholder:text-muted-foreground field-sizing-content min-h-6 flex-1 resize-none bg-transparent text-sm outline-none disabled:cursor-not-allowed"
								value={input}
								onChange={e => {
									const val = e.target.value
									if (activeCommand === null) {
										const m = /^\/(chat|create|suggest|review|help) (.*)$/.exec(val)
										if (m) {
											setActiveCommand(m[1] as ChatCommand)
											setInput(m[2] ?? "")
											setPickerIndex(0)
											return
										}
									}
									setInput(val)
									setPickerIndex(0)
								}}
								onKeyDown={handleKeyDown}
								placeholder={
									activeCommand
										? `Type your ${activeCommand} argument...`
										: "Ask a question, describe a contract, or type / for commands"
								}
								disabled={isPending}
								rows={1}
							/>
						</div>
					</div>
					<Button
						type="submit"
						disabled={isPending || (activeCommand === null && !input.trim())}
						className="shrink-0"
					>
						{isPending ? (
							<>
								<Spinner /> Working...
							</>
						) : (
							"Send"
						)}
					</Button>
				</form>
				<p className="text-muted-foreground mt-2 text-xs">{CONTRACT_COPILOT_DISCLAIMER}</p>
			</div>
		</div>
	)
}

function CreatedDraftMessage({
	draft,
	selected,
	onOpen,
}: {
	draft: DraftPreview
	selected: boolean
	onOpen: () => void
}) {
	return (
		<div className="space-y-3">
			<div>
				<p className="text-sm font-medium">Contract draft created</p>
				<p className="text-muted-foreground text-xs">
					Open the document preview to inspect, export, copy, download, or review it.
				</p>
			</div>
			<div className="max-h-28 overflow-hidden rounded-md border bg-white p-3 font-serif text-xs text-gray-900">
				<pre className="whitespace-pre-wrap">{draft.draftText}</pre>
			</div>
			{draft.clauses.length > 0 ? (
				<div className="flex flex-wrap gap-1.5">
					{draft.clauses.slice(0, 6).map(clause => (
						<span key={clause} className="bg-muted rounded-full px-2 py-0.5 text-xs">
							{clause}
						</span>
					))}
				</div>
			) : null}
			<Button type="button" size="sm" variant={selected ? "secondary" : "outline"} onClick={onOpen}>
				{selected ? "Preview open" : "Open preview"}
			</Button>
			<p className="text-muted-foreground border-t pt-2 text-xs">{draft.disclaimer}</p>
		</div>
	)
}
