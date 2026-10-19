"use client"

import { useEffect, useRef } from "react"
import Image from "next/image"
import { motion } from "motion/react"

import { cn } from "@/core/lib/utils"
import { brandAssets } from "@/core/brand/brand-assets"

export function Conversation({
	children,
	scrollDep = 0,
}: {
	children: React.ReactNode
	/** Only auto-scrolls when this changes and is > 0 — keeps the initial empty state showing from the top instead of jumping past the greeting. */
	scrollDep?: number
}) {
	const endRef = useRef<HTMLDivElement>(null)

	useEffect(() => {
		if (scrollDep > 0) {
			endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
		}
	}, [scrollDep])

	return (
		<div
			className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
			role="log"
			aria-live="polite"
			aria-label="Chat conversation"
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
		<div className={cn("flex items-end gap-2", isUser ? "justify-end" : "justify-start")}>
			{!isUser ? <AssistantAvatar /> : null}
			<div
				className={cn(
					"max-w-[80%] rounded-3xl px-3.5 py-2.5 text-base leading-relaxed shadow-sm",
					isUser
						? "bg-primary text-primary-foreground rounded-br-md"
						: "bg-primary/5 text-foreground border-primary/10 rounded-bl-md border"
				)}
			>
				{children}
			</div>
		</div>
	)
}

const BULLET_LINE = /^\s*[-*]\s+(.*)$/
const NUMBERED_LINE = /^\s*\d+[.)]\s+(.*)$/

type TextBlock = { type: "ul" | "ol"; items: string[] } | { type: "p"; text: string }

function parseTextBlocks(text: string): TextBlock[] {
	const lines = text.split("\n")
	const blocks: TextBlock[] = []
	let i = 0

	while (i < lines.length) {
		const line = lines[i]!
		const bulletMatch = BULLET_LINE.exec(line)
		const numberedMatch = NUMBERED_LINE.exec(line)

		if (bulletMatch || numberedMatch) {
			const type = bulletMatch ? "ul" : "ol"
			const pattern = bulletMatch ? BULLET_LINE : NUMBERED_LINE
			const items: string[] = []
			while (i < lines.length) {
				const match = pattern.exec(lines[i]!)
				if (!match) break
				items.push(match[1]!)
				i++
			}
			blocks.push({ type, items })
			continue
		}

		if (line.trim() === "") {
			i++
			continue
		}

		const paragraphLines: string[] = []
		while (
			i < lines.length &&
			lines[i]!.trim() !== "" &&
			!BULLET_LINE.test(lines[i]!) &&
			!NUMBERED_LINE.test(lines[i]!)
		) {
			paragraphLines.push(lines[i]!)
			i++
		}
		blocks.push({ type: "p", text: paragraphLines.join("\n") })
	}

	return blocks
}

const MARKDOWN_LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g

/** Turns `[label](https://…)` into links that open in a new tab; everything else stays plain text. */
function renderInline(text: string): React.ReactNode[] {
	const nodes: React.ReactNode[] = []
	let lastIndex = 0

	for (const match of text.matchAll(MARKDOWN_LINK)) {
		const start = match.index ?? 0
		if (start > lastIndex) nodes.push(text.slice(lastIndex, start))
		nodes.push(
			<a
				key={`link-${start}`}
				href={match[2]}
				target="_blank"
				rel="noopener noreferrer"
				className="text-primary font-medium underline underline-offset-2 hover:opacity-80"
			>
				{match[1]}
			</a>
		)
		lastIndex = start + match[0].length
	}

	if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
	return nodes
}

/** Renders assistant replies with real bullet/numbered lists and clickable links instead of flat text. */
export function ChatMessageContent({ text }: { text: string }) {
	const blocks = parseTextBlocks(text)
	return (
		<div className="space-y-2">
			{blocks.map((block, index) => {
				if (block.type === "p") {
					return (
						<p key={index} className="[overflow-wrap:anywhere] whitespace-pre-wrap">
							{renderInline(block.text)}
						</p>
					)
				}
				const ListTag = block.type
				return (
					<ListTag
						key={index}
						className={cn(
							"marker:text-primary/70 space-y-1 pl-4.5",
							block.type === "ul" ? "list-disc" : "list-decimal marker:font-semibold"
						)}
					>
						{block.items.map((item, itemIndex) => (
							<li key={itemIndex} className="[overflow-wrap:anywhere]">
								{renderInline(item)}
							</li>
						))}
					</ListTag>
				)
			})}
		</div>
	)
}

export function AssistantAvatar() {
	return (
		<div
			className="relative size-7 shrink-0 overflow-hidden rounded-full bg-white p-0.5 shadow-sm"
			aria-hidden
		>
			<Image src={brandAssets.icon} alt="" fill sizes="28px" className="object-contain" />
		</div>
	)
}

export function ThinkingBubble() {
	return (
		<div className="flex items-end justify-start gap-2">
			<AssistantAvatar />
			<div className="bg-primary/5 border-primary/10 flex items-center gap-1.5 rounded-3xl rounded-bl-md border px-3.5 py-3 shadow-sm">
				<span className="flex items-center gap-1" aria-hidden>
					{[0, 1, 2].map(index => (
						<motion.span
							key={index}
							className="bg-primary/60 size-1.5 rounded-full"
							animate={{ y: ["0%", "-40%", "0%"], opacity: [0.4, 1, 0.4] }}
							transition={{
								duration: 1,
								repeat: Infinity,
								ease: "easeInOut",
								delay: index * 0.16,
							}}
						/>
					))}
				</span>
				<span className="sr-only">Thinking…</span>
			</div>
		</div>
	)
}
