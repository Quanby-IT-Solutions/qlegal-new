"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"
import { cn } from "@/core/lib/utils"

const NOTIE_EMBED_URL = "https://support.notario.ph/embed/notie"
const NOTIE_ORIGIN = new URL(NOTIE_EMBED_URL).origin
/**
 * A close button inside Notie's own header can't be ours (cross-origin), so the embed asks:
 * `window.parent.postMessage({ type: "notie:close" }, "*")`.
 */
const NOTIE_CLOSE_MESSAGE = "notie:close"
/** Custom DOM event any page can dispatch to open Notie directly (e.g. KYC wait screen). */
export const NOTIE_OPEN_EVENT = "notie:open"

export function openNotieChat(): boolean {
	if (typeof window === "undefined") return false
	const event = new CustomEvent(NOTIE_OPEN_EVENT, { cancelable: true })
	window.dispatchEvent(event)
	return event.defaultPrevented
}

export interface NotieSupportWidgetProps {
	/** Show the floating "Hello! How can ... assist you today?" bubble on load (homepage only). */
	initialShowGreeting?: boolean
	/** Extra classes for the fixed container (e.g. mobile bottom offset on inner pages). */
	className?: string
}

/**
 * Launcher for the external Notie help-center chat. The embedded page has no close control
 * of its own, so the open/close state lives here: the round launcher turns into a close
 * button while the panel is open (kept outside the iframe so it never covers Notie's header).
 * The iframe loads on first open, so nothing is fetched for visitors who never ask, and then
 * stays mounted while hidden, so closing and reopening keeps the conversation.
 */
export function NotieSupportWidget({
	initialShowGreeting = true,
	className,
}: NotieSupportWidgetProps = {}) {
	const [isOpen, setIsOpen] = useState(false)
	const [hasOpened, setHasOpened] = useState(false)
	const [greetingDismissed, setGreetingDismissed] = useState(false)
	const showGreeting = initialShowGreeting && !greetingDismissed

	useEffect(() => {
		function handleMessage(event: MessageEvent) {
			if (event.origin !== NOTIE_ORIGIN) return
			if ((event.data as { type?: unknown } | null)?.type === NOTIE_CLOSE_MESSAGE) {
				setIsOpen(false)
			}
		}
		window.addEventListener("message", handleMessage)
		return () => window.removeEventListener("message", handleMessage)
	}, [])

	useEffect(() => {
		function handleOpenEvent(event: Event) {
			event.preventDefault()
			setIsOpen(true)
			setHasOpened(true)
			setGreetingDismissed(true)
		}
		window.addEventListener(NOTIE_OPEN_EVENT, handleOpenEvent)
		return () => window.removeEventListener(NOTIE_OPEN_EVENT, handleOpenEvent)
	}, [])

	useEffect(() => {
		if (!isOpen) return
		function onKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") setIsOpen(false)
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [isOpen])

	function toggleChat() {
		setIsOpen(open => !open)
		setHasOpened(true)
		setGreetingDismissed(true)
	}

	return (
		<div
			className={cn(
				"fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6",
				className
			)}
		>
			{hasOpened ? (
				<div
					className={cn(
						"bg-background h-[600px] max-h-[calc(100dvh-6.5rem)] w-[400px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border shadow-2xl",
						!isOpen && "hidden"
					)}
				>
					<iframe
						src={NOTIE_EMBED_URL}
						title="Notie"
						allow="microphone; camera"
						className="size-full border-0"
					/>
				</div>
			) : null}

			{!isOpen && showGreeting ? (
				<div className="bg-background hidden w-64 items-start gap-2 rounded-2xl border p-3 shadow-lg sm:flex">
					<button
						type="button"
						onClick={toggleChat}
						className="flex-1 text-left text-sm leading-snug"
					>
						Hello! How can {brand.name} assist you today?
					</button>
					<button
						type="button"
						onClick={() => setGreetingDismissed(true)}
						aria-label="Dismiss"
						className="hover:bg-muted text-muted-foreground shrink-0 rounded-full p-1 transition-colors"
					>
						<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" strokeWidth={2} />
					</button>
				</div>
			) : null}

			<button
				type="button"
				onClick={toggleChat}
				aria-label={isOpen ? "Close Notie chat" : "Open Notie chat"}
				aria-expanded={isOpen}
				className="ring-primary/15 relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-2 shadow-lg ring-4 transition-transform hover:scale-105 active:scale-95"
			>
				{isOpen ? (
					<HugeiconsIcon icon={Cancel01Icon} className="text-primary size-6" strokeWidth={2} />
				) : (
					<Image src={brandAssets.icon} alt="" fill sizes="56px" className="object-contain" />
				)}
			</button>
		</div>
	)
}
