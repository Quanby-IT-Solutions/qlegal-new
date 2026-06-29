"use client"

import { useEffect, useRef } from "react"

import { cn } from "@/core/lib/utils"

export function Conversation({
	children,
	className,
}: {
	children: React.ReactNode
	className?: string
}) {
	const endRef = useRef<HTMLDivElement>(null)

	useEffect(() => {
		endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
	})

	return (
		<div
			className={cn(
				"bg-muted/20 flex-1 space-y-6 overflow-y-auto rounded-lg border p-4",
				className
			)}
			role="log"
			aria-live="polite"
			aria-label="Contract Copilot conversation"
		>
			{children}
			<div ref={endRef} />
		</div>
	)
}

export function MessageBubble({
	role,
	children,
}: {
	role: "user" | "assistant"
	children: React.ReactNode
}) {
	const isUser = role === "user"
	return (
		<div className={cn("flex gap-3", isUser ? "justify-end" : "justify-start")}>
			{!isUser ? <Avatar label="AI" tone="assistant" /> : null}
			<div
				className={cn(
					"max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm",
					isUser
						? "bg-primary text-primary-foreground rounded-br-sm"
						: "bg-background rounded-bl-sm border"
				)}
			>
				{children}
			</div>
			{isUser ? <Avatar label="You" tone="user" /> : null}
		</div>
	)
}

function Avatar({ label, tone }: { label: string; tone: "user" | "assistant" }) {
	return (
		<div
			className={cn(
				"flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
				tone === "assistant" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
			)}
			aria-hidden
		>
			{label}
		</div>
	)
}

export function ThinkingBubble({ label }: { label: string }) {
	return (
		<div className="flex gap-3">
			<div
				className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
				aria-hidden
			>
				AI
			</div>
			<div className="bg-background flex items-center gap-2 rounded-2xl rounded-bl-sm border px-4 py-3 shadow-sm">
				<span className="flex gap-1" aria-hidden>
					<span className="bg-primary/60 size-2 animate-bounce rounded-full [animation-delay:-0.3s]" />
					<span className="bg-primary/60 size-2 animate-bounce rounded-full [animation-delay:-0.15s]" />
					<span className="bg-primary/60 size-2 animate-bounce rounded-full" />
				</span>
				<span className="text-muted-foreground text-sm">{label}</span>
			</div>
		</div>
	)
}

export function EmptyState({ title, description }: { title: string; description: string }) {
	return (
		<div className="flex h-full min-h-72 flex-col items-center justify-center gap-2 text-center">
			<div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full text-lg font-semibold">
				CC
			</div>
			<p className="text-base font-medium">{title}</p>
			<p className="text-muted-foreground max-w-md text-sm">{description}</p>
		</div>
	)
}
