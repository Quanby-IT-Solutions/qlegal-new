"use client"

import * as React from "react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { cn } from "@/core/lib/utils"

type ChatBubbleContextValue = {
	variant: "sent" | "received"
	isFirst: boolean
	isLast: boolean
}

const ChatBubbleContext = React.createContext<ChatBubbleContextValue>({
	variant: "received",
	isFirst: true,
	isLast: true,
})

export function useChatBubble() {
	return React.useContext(ChatBubbleContext)
}

export function getBubbleBorderRadius(
	variant: "sent" | "received",
	isFirst: boolean,
	isLast: boolean
): string {
	const both = isFirst && isLast
	if (variant === "sent") {
		if (both) return "rounded-2xl"
		if (isFirst && !isLast) return "rounded-2xl rounded-br-xs"
		if (isLast && !isFirst) return "rounded-2xl rounded-tr-xs"
		return "rounded-2xl rounded-tr-xs rounded-br-xs"
	}

	if (both) return "rounded-2xl"
	if (isFirst && !isLast) return "rounded-2xl rounded-bl-xs"
	if (isLast && !isFirst) return "rounded-2xl rounded-tl-xs"
	return "rounded-2xl rounded-tl-xs rounded-bl-xs"
}

function ChatList({ children, className }: { children: React.ReactNode; className?: string }) {
	return (
		<div className={cn("mx-auto flex w-full max-w-3xl flex-col gap-0 pb-4", className)}>
			{children}
		</div>
	)
}

type ChatBubbleProps = {
	variant: "sent" | "received"
	isFirst?: boolean
	isLast?: boolean
	children: React.ReactNode
	className?: string
	onClick?: () => void
	timestamp?: string
}

function ChatBubble({
	variant,
	isFirst = true,
	isLast = true,
	children,
	className,
	onClick,
	timestamp,
}: ChatBubbleProps) {
	const inner = (
		<div
			className={cn(
				"flex max-w-[85%] items-start gap-2 sm:max-w-[78%] lg:max-w-[70%]",
				variant === "sent" && "flex-row-reverse",
				onClick && "cursor-pointer"
			)}
			onClick={onClick}
		>
			{children}
		</div>
	)

	return (
		<ChatBubbleContext.Provider value={{ variant, isFirst, isLast }}>
			<div className={cn("flex", variant === "sent" ? "justify-end" : "justify-start", className)}>
				{timestamp ? (
					<TooltipProvider delay={300}>
						<Tooltip>
							<TooltipTrigger render={inner} />
							<TooltipContent side="top" align="end">
								{timestamp}
							</TooltipContent>
						</Tooltip>
					</TooltipProvider>
				) : (
					inner
				)}
			</div>
		</ChatBubbleContext.Provider>
	)
}

type ChatBubbleAvatarProps = {
	src?: string
	fallback?: string
	showAvatar?: boolean
	className?: string
}

function ChatBubbleAvatar({ src, fallback, showAvatar = true, className }: ChatBubbleAvatarProps) {
	const { variant } = useChatBubble()

	if (variant === "sent") return null
	if (!showAvatar) return <span className="size-7 shrink-0" />

	return (
		<Avatar className={cn("size-7 shrink-0", className)}>
			<AvatarImage src={src} />
			<AvatarFallback className="bg-primary text-primary-foreground text-[0.625rem]">
				{fallback ?? "?"}
			</AvatarFallback>
		</Avatar>
	)
}

type ChatBubbleMessageProps = {
	children?: React.ReactNode
	typing?: boolean
	className?: string
}

function ChatBubbleMessage({ children, typing = false, className }: ChatBubbleMessageProps) {
	const { variant, isFirst, isLast } = useChatBubble()

	if (typing) {
		return (
			<div className="bg-muted flex h-8 items-center rounded-2xl rounded-bl-md px-3">
				<div className="flex -space-x-2">
					<span className="bg-muted-foreground/70 animate-typing-dot-bounce size-1.5 rounded-full" />
					<span className="bg-muted-foreground/70 animate-typing-dot-bounce size-1.5 rounded-full [animation-delay:90ms]" />
					<span className="bg-muted-foreground/70 animate-typing-dot-bounce size-1.5 rounded-full [animation-delay:180ms]" />
				</div>
			</div>
		)
	}

	const borderRadius = getBubbleBorderRadius(variant, isFirst, isLast)

	return (
		<div
			data-slot="chat-bubble-message"
			className={cn(
				"px-3.5 py-2 text-sm leading-relaxed shadow-xs",
				variant === "sent"
					? "bg-primary text-primary-foreground"
					: "bg-background text-foreground border",
				borderRadius,
				className
			)}
		>
			{children}
		</div>
	)
}

type ChatBubbleTimestampProps = {
	children: React.ReactNode
	className?: string
}

function ChatBubbleTimestamp({ children, className }: ChatBubbleTimestampProps) {
	const { variant } = useChatBubble()

	return (
		<p
			className={cn(
				"text-muted-foreground text-[0.625rem]",
				variant === "sent" && "text-right",
				className
			)}
		>
			{children}
		</p>
	)
}

type ChatTimeSeparatorProps = {
	children: React.ReactNode
	className?: string
}

function ChatTimeSeparator({ children, className }: ChatTimeSeparatorProps) {
	return (
		<div className={cn("flex items-center justify-center py-3", className)}>
			<span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[0.625rem]">
				{children}
			</span>
		</div>
	)
}

type ChatEmptyStateProps = {
	title: string
	description?: string
	children?: React.ReactNode
	className?: string
}

function ChatEmptyState({ title, description, children, className }: ChatEmptyStateProps) {
	return (
		<div
			className={cn(
				"text-muted-foreground flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm",
				className
			)}
		>
			<p className="text-foreground text-sm font-medium">{title}</p>
			{description ? <p className="max-w-sm text-xs">{description}</p> : null}
			{children}
		</div>
	)
}

export const Chat = {
	List: ChatList,
	Bubble: ChatBubble,
	BubbleAvatar: ChatBubbleAvatar,
	BubbleMessage: ChatBubbleMessage,
	BubbleTimestamp: ChatBubbleTimestamp,
	EmptyState: ChatEmptyState,
	TimeSeparator: ChatTimeSeparator,
}
