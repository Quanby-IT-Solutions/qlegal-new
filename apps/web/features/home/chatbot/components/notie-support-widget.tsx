"use client"

import { useState } from "react"
import Image from "next/image"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brandAssets } from "@/core/brand/brand-assets"
import { cn } from "@/core/lib/utils"

const NOTIE_EMBED_URL = "https://support.notario.ph/embed/notie"

/**
 * Launcher for the external Notie help-center chat. The embedded page has no close control
 * of its own, so the open/close state lives here: the round launcher turns into a close
 * button while the panel is open (kept outside the iframe so it never covers Notie's header).
 * The iframe loads on first open, so nothing is fetched for visitors who never ask, and then
 * stays mounted while hidden, so closing and reopening keeps the conversation.
 */
export function NotieSupportWidget() {
	const [isOpen, setIsOpen] = useState(false)
	const [hasOpened, setHasOpened] = useState(false)

	function toggleChat() {
		setIsOpen(open => !open)
		setHasOpened(true)
	}

	return (
		<div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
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
