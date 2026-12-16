"use client"

import * as React from "react"

import { authClient } from "@/services/better-auth/auth-client"
import { useConversationsQuery, type Conversation } from "@/features/messages/api/messages.hooks"
import {
	drawFaviconBadge,
	formatUnreadTitle,
	totalUnreadCount,
} from "@/features/messages/lib/tab-unread-badge"

type SavedIcon = { link: HTMLLinkElement; href: string; created: boolean }

function iconLinks(): HTMLLinkElement[] {
	return Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'))
}

/**
 * Tab badge for unread QChat messages: "(N) " title prefix and a red favicon dot. Reads the
 * shared conversations cache (kept live by the realtime listeners) and restores both at zero.
 */
export function ChatTabUnreadBadge() {
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""
	if (!userId) return null
	return <ChatTabUnreadBadgeInner />
}

function ChatTabUnreadBadgeInner() {
	const conversationsQuery = useConversationsQuery()
	const count = totalUnreadCount(conversationsQuery.data as Conversation[] | undefined)
	const savedIconsRef = React.useRef<SavedIcon[] | null>(null)

	// Title: keep the prefix even when Next.js swaps the <title> on navigation.
	React.useEffect(() => {
		const apply = () => {
			const next = formatUnreadTitle(document.title, count)
			if (document.title !== next) document.title = next
		}
		apply()
		if (count <= 0 || typeof MutationObserver === "undefined") return
		const observer = new MutationObserver(apply)
		observer.observe(document.head, { subtree: true, childList: true, characterData: true })
		return () => {
			observer.disconnect()
			const plain = formatUnreadTitle(document.title, 0)
			if (document.title !== plain) document.title = plain
		}
	}, [count])

	// Favicon: draw a badge over the original icon; put the original back at zero.
	React.useEffect(() => {
		const restore = () => {
			const saved = savedIconsRef.current
			if (!saved) return
			for (const icon of saved) {
				if (icon.created) icon.link.remove()
				else icon.link.href = icon.href
			}
			savedIconsRef.current = null
		}
		if (count <= 0) {
			restore()
			return
		}
		if (!savedIconsRef.current) {
			const links = iconLinks()
			if (links.length === 0) {
				const link = document.createElement("link")
				link.rel = "icon"
				document.head.appendChild(link)
				savedIconsRef.current = [{ link, href: "", created: true }]
			} else {
				savedIconsRef.current = links.map(link => ({
					link,
					href: link.getAttribute("href") ?? link.href,
					created: false,
				}))
			}
		}
		const saved = savedIconsRef.current
		const originalHref = saved.find(icon => icon.href)?.href ?? "/favicon.ico"
		let cancelled = false
		const paint = (image: HTMLImageElement | null) => {
			if (cancelled) return
			const dataUrl = drawFaviconBadge(image, count)
			if (!dataUrl) return
			for (const icon of saved) icon.link.href = dataUrl
		}
		const image = new Image()
		image.onload = () => paint(image)
		image.onerror = () => paint(null)
		image.src = originalHref
		return () => {
			cancelled = true
		}
	}, [count])

	// Put everything back when signing out or unmounting.
	React.useEffect(
		() => () => {
			const saved = savedIconsRef.current
			if (saved) {
				for (const icon of saved) {
					if (icon.created) icon.link.remove()
					else icon.link.href = icon.href
				}
				savedIconsRef.current = null
			}
		},
		[]
	)

	return null
}
