"use client"

import { useEffect, useRef, useState } from "react"

import {
	CONTRACT_COPILOT_DISCLAIMER,
	ReviewContractCopilotInputSchema,
	SuggestContractCopilotInputSchema,
	type ContractCopilotFinding,
	type ReviewContractCopilotResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	useCreateContractDraftStream,
	useReviewContractMutation,
	useSuggestContractRewritesMutation,
} from "@/features/contract-copilot/api/contract-copilot.hooks"
import { CreateDocumentPreview } from "@/features/contract-copilot/components/create-document-preview"
import { ResultActions } from "@/features/contract-copilot/components/result-actions"
import {
	Conversation,
	MessageBubble,
	ThinkingBubble,
} from "@/features/contract-copilot/components/chat/chat-primitives"
import { FileUploadButton } from "@/features/contract-copilot/components/chat/prompt-input"
import {
	ReviewResultMessage,
	SuggestResultMessage,
} from "@/features/contract-copilot/components/chat/result-messages"

type SuggestResult = import("@repo/contracts").SuggestContractCopilotResult

type ChatMessage =
	| { id: string; role: "user"; text: string }
	| {
			id: string
			role: "assistant"
			kind: "create"
			draftText: string
			clauses: string[]
			missingInfo: string[]
			disclaimer: string
	  }
	| { id: string; role: "assistant"; kind: "suggest"; result: SuggestResult }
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

function parseCommand(raw: string): { command: string; arg: string } {
	const trimmed = raw.trim()
	if (!trimmed.startsWith("/")) return { command: "create", arg: trimmed }
	const space = trimmed.indexOf(" ")
	if (space === -1) return { command: trimmed.slice(1).toLowerCase(), arg: "" }
	return { command: trimmed.slice(1, space).toLowerCase(), arg: trimmed.slice(space + 1).trim() }
}

function normalizeEvidenceText(value: string) {
	return value.trim().replace(/\s+/g, " ").toLocaleLowerCase()
}

const HELP_TEXT = `Commands: /create [description], /suggest [clause], /review [contract text]. Or just type your request to draft a contract. You can also upload a PDF, DOCX, or TXT file to review it.`

const SLASH_COMMANDS = [
	{ name: "create", description: "Draft a new contract from a description" },
	{ name: "suggest", description: "Get 3 rewrite alternatives for a clause" },
	{ name: "review", description: "Find risks and issues in a contract" },
	{ name: "help", description: "Show available commands" },
]

export function ContractCopilotChat() {
	const [messages, setMessages] = useState<ChatMessage[]>([])
	const [activeCommand, setActiveCommand] = useState<string | null>(null)
	const [input, setInput] = useState("")
	const [error, setError] = useState<string>()
	const [uploadError, setUploadError] = useState<string>()
	const [pickerIndex, setPickerIndex] = useState(0)
	const textareaRef = useRef<HTMLTextAreaElement>(null)

	const { state: streamState, start: startStream } = useCreateContractDraftStream()
	const suggestMutation = useSuggestContractRewritesMutation()
	const reviewMutation = useReviewContractMutation()

	const prevStreamStatus = useRef(streamState.status)
	const pendingCreateText = useRef<string | undefined>(undefined)

	const isStreaming = streamState.status === "streaming"
	const isPending = isStreaming || suggestMutation.isPending || reviewMutation.isPending

	const slashQuery =
		activeCommand === null && input.startsWith("/") && !input.includes(" ")
			? input.slice(1).toLowerCase()
			: null
	const pickerCommands =
		slashQuery !== null ? SLASH_COMMANDS.filter(c => c.name.startsWith(slashQuery)) : []
	const showPicker = pickerCommands.length > 0

	useEffect(() => {
		const prev = prevStreamStatus.current
		prevStreamStatus.current = streamState.status

		if (prev === "streaming" && streamState.status === "done") {
			setMessages(msgs => [
				...msgs,
				{
					id: newId(),
					role: "assistant",
					kind: "create",
					draftText: streamState.draftText,
					clauses: streamState.clauses,
					missingInfo: streamState.missingInfo,
					disclaimer: streamState.disclaimer,
				},
			])
			pendingCreateText.current = undefined
		}

		if (prev === "streaming" && streamState.status === "error") {
			const captured = pendingCreateText.current
			const errorMsg = streamState.message
			setMessages(msgs => [
				...msgs,
				{
					id: newId(),
					role: "assistant",
					kind: "fallback",
					text: errorMsg,
					onRetry: () => {
						if (captured) void runCreate(captured)
					},
				},
			])
			pendingCreateText.current = undefined
		}
	}, [streamState]) // eslint-disable-line react-hooks/exhaustive-deps

	function pushUser(text: string) {
		setMessages(curr => [...curr, { id: newId(), role: "user", text }])
	}

	function pushFallback(message: string, onRetry: () => void) {
		setMessages(curr => [
			...curr,
			{ id: newId(), role: "assistant", kind: "fallback", text: message, onRetry },
		])
	}

	async function runCreate(message: string) {
		if (!message.trim()) {
			setError("Describe the contract you need.")
			return
		}
		setError(undefined)
		pushUser(message)
		pendingCreateText.current = message
		await startStream(message)
	}

	async function runSuggest(clause: string) {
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
		pushUser(`/suggest ${clause}`)
		suggestMutation.reset()
		try {
			const result = await suggestMutation.mutateAsync(parsed.data)
			const isFallback =
				result.alternatives.length === 3 &&
				result.alternatives.every(alt => alt.text.trim() === clause.trim())
			if (isFallback) {
				pushFallback(
					`${CONTRACT_COPILOT_DISCLAIMER} Could not produce alternatives.`,
					() => void runSuggest(clause)
				)
				return
			}
			setMessages(curr => [
				...curr,
				{ id: newId(), role: "assistant", kind: "suggest", result },
			])
		} catch (caught) {
			pushFallback(
				caught instanceof Error ? caught.message : "Something went wrong.",
				() => void runSuggest(clause)
			)
		}
	}

	async function runReview(text: string) {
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
		pushUser("Review this contract for risks.")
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
					() => void runReview(text)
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
				() => void runReview(text)
			)
		}
	}

	async function runWithInput(raw: string) {
		const { command, arg } = parseCommand(raw)
		if (command === "create") return runCreate(arg || raw)
		if (command === "suggest") return runSuggest(arg)
		if (command === "review") return runReview(arg)
		if (command === "help") {
			pushUser(raw)
			setMessages(curr => [...curr, { id: newId(), role: "assistant", kind: "help" }])
			return
		}
		pushUser(raw)
		setMessages(curr => [...curr, { id: newId(), role: "assistant", kind: "help" }])
	}

	function handleSubmit() {
		const raw = activeCommand ? `/${activeCommand} ${input}` : input
		const trimmed = raw.trim()
		if (!trimmed || isPending) return
		setInput("")
		setActiveCommand(null)
		setUploadError(undefined)
		setError(undefined)
		void runWithInput(trimmed)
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

	const thinkingLabel =
		reviewMutation.isPending ? "Reviewing for risks..." : "Preparing alternatives..."

	return (
		<div className="flex h-[calc(100vh-13rem)] flex-col gap-3">
			<Conversation>
				{messages.length === 0 && !isPending ? (
					<div className="flex h-full min-h-72 flex-col items-center justify-center gap-3 text-center">
						<div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full text-lg font-semibold">
							CC
						</div>
						<p className="text-base font-medium">Contract Copilot</p>
						<p className="text-muted-foreground max-w-sm text-sm">
							Describe a contract to draft, paste a clause to improve, or upload a document to
							review. Use <code className="bg-muted rounded px-1">/create</code>,{" "}
							<code className="bg-muted rounded px-1">/suggest</code>, or{" "}
							<code className="bg-muted rounded px-1">/review</code> to be explicit.
						</p>
					</div>
				) : null}

				{messages.map(message => (
					<MessageBubble key={message.id} role={message.role}>
						{message.role === "user" ? (
							<p className="whitespace-pre-wrap">{message.text}</p>
						) : message.kind === "create" ? (
							<CreateDraftCard
								draftText={message.draftText}
								clauses={message.clauses}
								missingInfo={message.missingInfo}
								disclaimer={message.disclaimer}
								onReviewDraft={text => void runReview(text)}
							/>
						) : message.kind === "suggest" ? (
							<SuggestResultMessage result={message.result} />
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

				{isStreaming ? (
					<MessageBubble role="assistant">
						<div className="h-96 w-full min-w-80">
							<CreateDocumentPreview state={streamState} />
						</div>
					</MessageBubble>
				) : null}

				{suggestMutation.isPending || reviewMutation.isPending ? (
					<ThinkingBubble label={thinkingLabel} />
				) : null}
			</Conversation>

			<div className="shrink-0 rounded-lg border bg-background p-3 shadow-sm">
				{error ? <p className="text-destructive mb-2 text-sm">{error}</p> : null}
				{uploadError ? <p className="text-destructive mb-2 text-sm">{uploadError}</p> : null}
				<form
					onSubmit={e => {
						e.preventDefault()
						handleSubmit()
					}}
					className="flex items-end gap-2"
				>
					<FileUploadButton
						disabled={isPending}
						onExtracted={(text, _name) => {
							setUploadError(undefined)
							void runReview(text)
						}}
						onError={msg => setUploadError(msg)}
					/>
					<div className="relative flex-1">
						{showPicker && (
							<div className="bg-background border-border absolute bottom-full left-0 z-50 mb-1 w-full min-w-56 overflow-hidden rounded-lg border shadow-lg">
								<p className="text-muted-foreground px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide">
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
								<span className="mt-px flex shrink-0 items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary">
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
										×
									</button>
								</span>
							)}
							<textarea
								ref={textareaRef}
								className="field-sizing-content min-h-6 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
								value={input}
								onChange={e => {
									const val = e.target.value
									if (activeCommand === null) {
										const m = /^\/(create|suggest|review|help) (.*)$/.exec(val)
										if (m) {
											setActiveCommand(m[1]!)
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
										: "Describe a contract, or type / for commands — Enter to send"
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
						{isStreaming || suggestMutation.isPending || reviewMutation.isPending ? (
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

function CreateDraftCard({
	draftText,
	clauses,
	missingInfo,
	disclaimer,
	onReviewDraft,
}: {
	draftText: string
	clauses: string[]
	missingInfo: string[]
	disclaimer: string
	onReviewDraft: (draft: string) => void
}) {
	return (
		<div className="w-full space-y-3">
			<p className="text-sm font-medium">Here is your draft</p>
			<div className="max-h-80 overflow-auto rounded-md border bg-white p-4 font-serif text-sm dark:bg-zinc-50">
				<pre className="whitespace-pre-wrap text-gray-900">{draftText}</pre>
			</div>
			{clauses.length > 0 ? (
				<div className="space-y-1.5">
					<p className="text-xs font-medium">Sections</p>
					<div className="flex flex-wrap gap-1.5">
						{clauses.map((clause, i) => (
							<span key={i} className="bg-muted rounded-full px-2 py-0.5 text-xs">
								{clause}
							</span>
						))}
					</div>
				</div>
			) : null}
			{missingInfo.length > 0 ? (
				<div className="space-y-1">
					<p className="text-xs font-medium text-amber-600">Missing information</p>
					<ul className="space-y-0.5">
						{missingInfo.map((item, i) => (
							<li key={i} className="text-muted-foreground text-xs">
								• {item}
							</li>
						))}
					</ul>
				</div>
			) : null}
			<ResultActions
				text={draftText}
				filename="contract-draft"
				extra={
					<Button type="button" variant="outline" size="sm" onClick={() => onReviewDraft(draftText)}>
						Review for risks
					</Button>
				}
			/>
			<p className="text-muted-foreground border-t pt-2 text-xs">{disclaimer}</p>
		</div>
	)
}
