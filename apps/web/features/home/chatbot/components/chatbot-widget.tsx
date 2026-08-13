"use client"

import { useEffect, useId, useRef, useState } from "react"
import Image from "next/image"
import {
	ArrowRight01Icon,
	Cancel01Icon,
	HelpCircleIcon,
	RefreshIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { AnimatePresence, motion } from "motion/react"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import { useChatbotMutation, useFeaturedQuestionsQuery } from "../api/chatbot.hooks"
import {
	ChatMessageContent,
	Conversation,
	MessageBubble,
	ThinkingBubble,
} from "./chatbot-primitives"

type ChatMessage = {
	id: string
	role: "user" | "assistant"
	text: string
}

function newId() {
	return Math.random().toString(36).slice(2)
}

const SESSION_STORAGE_KEY = "qlegal-chatbot-session-id"

function getSessionId(): string | undefined {
	if (typeof window === "undefined") return undefined
	try {
		const existing = window.localStorage.getItem(SESSION_STORAGE_KEY)
		if (existing) return existing
		const created = crypto.randomUUID()
		window.localStorage.setItem(SESSION_STORAGE_KEY, created)
		return created
	} catch {
		return undefined
	}
}

function SuggestedQuestions({
	questions,
	onSelect,
	disabled,
}: {
	questions: string[]
	onSelect: (question: string) => void
	disabled: boolean
}) {
	if (questions.length === 0) return null
	return (
		<div className="flex flex-col gap-2">
			{questions.map(question => (
				<motion.button
					key={question}
					type="button"
					onClick={() => onSelect(question)}
					disabled={disabled}
					whileHover={disabled ? undefined : { scale: 1.015 }}
					whileTap={disabled ? undefined : { scale: 0.98 }}
					transition={{ type: "spring", stiffness: 500, damping: 30 }}
					className="from-primary to-primary/80 text-primary-foreground flex w-full items-center justify-between gap-3 rounded-full bg-gradient-to-br px-4 py-2.5 text-left text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
				>
					<span>{question}</span>
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						className="size-4 shrink-0 opacity-80"
						strokeWidth={2}
					/>
				</motion.button>
			))}
		</div>
	)
}

export function ChatbotWidget() {
	const [isOpen, setIsOpen] = useState(false)
	const [messages, setMessages] = useState<ChatMessage[]>([])
	const [input, setInput] = useState("")
	const [error, setError] = useState<string>()
	const [showFaqs, setShowFaqs] = useState(false)
	const [showGreeting, setShowGreeting] = useState(true)
	const textareaRef = useRef<HTMLTextAreaElement>(null)
	const fabRef = useRef<HTMLButtonElement>(null)
	const panelHeadingId = useId()

	// Only fires on the open transition — isOpen starts false, so this correctly does
	// nothing on initial mount (no unsolicited focus steal on page load).
	useEffect(() => {
		if (isOpen) textareaRef.current?.focus()
	}, [isOpen])

	function closeChat() {
		setIsOpen(false)
		fabRef.current?.focus()
	}

	const mutation = useChatbotMutation()
	const pending = mutation.isPending
	const featuredQuestionsQuery = useFeaturedQuestionsQuery()
	const suggestedQuestions = (featuredQuestionsQuery.data ?? []).map(item => item.question)

	function resetChat() {
		mutation.reset()
		setMessages([])
		setInput("")
		setError(undefined)
		setShowFaqs(false)
	}

	async function send(text: string) {
		const trimmed = text.trim()
		if (!trimmed || pending) return

		setError(undefined)
		setInput("")
		setShowFaqs(false)
		setMessages(curr => [...curr, { id: newId(), role: "user", text: trimmed }])

		const history = messages
			.slice(-6)
			.map(message => ({ role: message.role, content: message.text.slice(0, 1000) }))

		try {
			const result = await mutation.mutateAsync({
				message: trimmed,
				history,
				sessionId: getSessionId(),
			})
			setMessages(curr => [...curr, { id: newId(), role: "assistant", text: result.reply }])
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.")
		}
	}

	function openChat() {
		setIsOpen(true)
		setShowGreeting(false)
	}

	function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
		if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault()
			void send(input)
		}
	}

	return (
		<div className="fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6">
			<AnimatePresence>
				{!isOpen && showGreeting ? (
					<motion.div
						key="greeting"
						initial={{ opacity: 0, y: 8, scale: 0.95 }}
						animate={{
							opacity: 1,
							y: 0,
							scale: 1,
							transition: { type: "spring", stiffness: 420, damping: 30 },
						}}
						exit={{ opacity: 0, y: 8, scale: 0.95, transition: { duration: 0.12, ease: "easeIn" } }}
						className="from-primary/15 border-primary/10 absolute right-2 bottom-[calc(100%-0.5rem)] w-64 rounded-2xl border bg-gradient-to-br to-transparent p-3 pb-5 shadow-xl backdrop-blur-sm sm:right-3"
					>
						<div className="flex items-start gap-2.5">
							<button type="button" onClick={openChat} className="min-w-0 flex-1 text-left">
								<p className="text-primary text-[10px] font-bold tracking-[0.14em] uppercase">
									QLegal Assistant
								</p>
								<p className="mt-0.5 text-sm leading-snug font-medium">
									Hello! How can I help you today? 👋
								</p>
							</button>
							<button
								type="button"
								onClick={() => setShowGreeting(false)}
								aria-label="Dismiss"
								className="hover:bg-background/60 text-muted-foreground hover:text-foreground shrink-0 rounded-full p-1 transition-colors"
							>
								<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" strokeWidth={2} />
							</button>
						</div>
						{/* Tail pointing down at the avatar's head. */}
						<span className="from-primary/15 border-primary/10 absolute -bottom-1.5 right-9 size-3 rotate-45 border-r border-b bg-gradient-to-br to-transparent sm:right-11" />
					</motion.div>
				) : null}
			</AnimatePresence>

			<AnimatePresence mode="wait" initial={false}>
				{isOpen ? (
					<motion.div
						key="panel"
						initial={{ opacity: 0, scale: 0.9, y: 16 }}
						animate={{
							opacity: 1,
							scale: 1,
							y: 0,
							transition: { type: "spring", stiffness: 420, damping: 30 },
						}}
						exit={{ opacity: 0, scale: 0.9, y: 16, transition: { duration: 0.12, ease: "easeIn" } }}
						style={{ transformOrigin: "bottom right" }}
						role="dialog"
						aria-modal="false"
						aria-labelledby={panelHeadingId}
						onKeyDown={event => {
							if (event.key === "Escape") closeChat()
						}}
						className="bg-background flex h-[34rem] max-h-[calc(100vh-6rem)] w-[23rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border shadow-2xl"
					>
						<div className="from-primary to-primary/85 text-primary-foreground relative shrink-0 bg-gradient-to-br px-5 pt-5 pb-6">
							<div className="flex items-start gap-3 pr-8">
								<div className="relative size-12 shrink-0 overflow-hidden rounded-full bg-white shadow-md ring-2 ring-white/25">
									<Image
										src="/chatbot-avatar.png"
										alt=""
										fill
										sizes="48px"
										className="object-cover object-top"
									/>
								</div>
								<div className="min-w-0 flex-1 pt-1">
									<p className="text-primary-foreground/70 text-[11px] font-bold tracking-[0.18em] uppercase">
										QLegal Assistant
									</p>
									<h2 id={panelHeadingId} className="mt-0.5 text-xl leading-tight font-bold">
										Ask about QLegal
									</h2>
								</div>
							</div>

							<div className="absolute top-4 right-4">
								<button
									type="button"
									onClick={closeChat}
									aria-label="Close chat"
									className="text-primary flex size-7 shrink-0 items-center justify-center rounded-full bg-white shadow-sm transition-colors hover:bg-white/90"
								>
									<HugeiconsIcon icon={Cancel01Icon} className="size-4" strokeWidth={2} />
								</button>
							</div>
						</div>

						<Conversation scrollDep={messages.length + (pending ? 1 : 0)}>
							{messages.length === 0 ? (
								<div className="bg-primary/5 border-primary/10 relative mt-2 ml-1 rounded-2xl border px-4 py-3 text-base leading-relaxed">
									{/* <span className="bg-primary/5 border-primary/10 absolute -top-1.5 left-6 size-3 rotate-45 border-t border-l" /> */}
									Hi there! 👋 Ask me anything about QLegal&apos;s notarization workflow, features,
									document verification, compliance, or how to get in touch.
								</div>
							) : null}

							{messages.length === 0 ? (
								<SuggestedQuestions
									questions={suggestedQuestions}
									onSelect={question => void send(question)}
									disabled={pending}
								/>
							) : null}

							{messages.map(message =>
								message.role === "assistant" ? (
									<MessageBubble key={message.id} role="assistant">
										<ChatMessageContent text={message.text} />
									</MessageBubble>
								) : (
									<MessageBubble key={message.id} role="user">
										<p className="[overflow-wrap:anywhere] whitespace-pre-wrap">{message.text}</p>
									</MessageBubble>
								)
							)}

							{messages.length > 0 && showFaqs ? (
								<SuggestedQuestions
									questions={suggestedQuestions}
									onSelect={question => void send(question)}
									disabled={pending}
								/>
							) : null}

							{pending ? <ThinkingBubble /> : null}
						</Conversation>

						<form
							onSubmit={event => {
								event.preventDefault()
								void send(input)
							}}
							className="bg-background/95 shrink-0 border-t p-3 backdrop-blur-sm"
						>
							{error ? <p className="text-destructive mb-2 text-sm">{error}</p> : null}
							<div
								className={cn(
									"border-input focus-within:border-ring focus-within:ring-ring/50 bg-muted/40 rounded-2xl border p-2 transition-colors focus-within:ring-3",
									pending && "cursor-not-allowed opacity-70"
								)}
							>
								<textarea
									ref={textareaRef}
									value={input}
									onChange={event => setInput(event.target.value)}
									onKeyDown={handleKeyDown}
									placeholder="Ask a question..."
									aria-label="Ask a question"
									disabled={pending}
									rows={1}
									className="placeholder:text-muted-foreground field-sizing-content max-h-24 min-h-8 w-full resize-none bg-transparent px-1 py-1 text-base [overflow-wrap:anywhere] outline-none disabled:cursor-not-allowed"
								/>
								<div className="mt-1 flex items-center justify-between">
									<div className="flex items-center gap-0.5">
										<button
											type="button"
											onClick={resetChat}
											aria-label="Reset chat"
											title="Reset chat"
											className="hover:bg-background text-muted-foreground hover:text-foreground flex size-7 shrink-0 items-center justify-center rounded-full transition-colors"
										>
											<HugeiconsIcon icon={RefreshIcon} className="size-3.5" strokeWidth={2} />
										</button>
										{suggestedQuestions.length > 0 ? (
											<button
												type="button"
												onClick={() => setShowFaqs(shown => !shown)}
												aria-label="Show frequently asked questions"
												title="Show FAQs"
												className={cn(
													"hover:bg-background text-muted-foreground hover:text-foreground flex size-7 shrink-0 items-center justify-center rounded-full transition-colors",
													showFaqs && "bg-background text-foreground"
												)}
											>
												<HugeiconsIcon icon={HelpCircleIcon} className="size-3.5" strokeWidth={2} />
											</button>
										) : null}
									</div>
									<Button
										type="submit"
										disabled={pending || !input.trim()}
										size="sm"
										className="shrink-0 rounded-xl"
									>
										{pending ? <Spinner /> : "Send"}
									</Button>
								</div>
							</div>
						</form>
					</motion.div>
				) : (
					<motion.button
						key="fab"
						ref={fabRef}
						type="button"
						onClick={openChat}
						initial={{ opacity: 0, scale: 0.85, y: 12 }}
						animate={{
							opacity: 1,
							scale: 1,
							y: 0,
							transition: { type: "spring", stiffness: 420, damping: 24 },
						}}
						exit={{ opacity: 0, scale: 0.85, y: 12, transition: { duration: 0.12, ease: "easeIn" } }}
						whileHover={{ scale: 1.05, y: -2 }}
						whileTap={{ scale: 0.96 }}
						aria-label="Open chat"
						className="relative size-24 shrink-0 sm:size-28"
					>
						<Image
							src="/chatbot-avatar.png"
							alt=""
							fill
							sizes="(min-width: 640px) 112px, 96px"
							className="object-contain object-bottom drop-shadow-xl"
							priority
						/>
					</motion.button>
				)}
			</AnimatePresence>
		</div>
	)
}
