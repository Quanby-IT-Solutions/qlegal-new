"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"

const ChatbotWidget = dynamic(
	() =>
		import("@/features/home/chatbot/components/chatbot-widget").then(mod => mod.ChatbotWidget),
	{ ssr: false }
)

export function ChatbotWidgetLoader() {
	const [shouldLoad, setShouldLoad] = useState(false)

	useEffect(() => {
		const requestIdleCallback = window.requestIdleCallback as
			| ((callback: IdleRequestCallback, options?: IdleRequestOptions) => number)
			| undefined
		const cancelIdleCallback = window.cancelIdleCallback as ((handle: number) => void) | undefined
		const idle =
			requestIdleCallback
				? requestIdleCallback(() => setShouldLoad(true), { timeout: 2500 })
				: window.setTimeout(() => setShouldLoad(true), 1200)

		return () => {
			if (cancelIdleCallback) {
				cancelIdleCallback(idle)
			} else {
				window.clearTimeout(idle)
			}
		}
	}, [])

	return shouldLoad ? <ChatbotWidget /> : null
}
