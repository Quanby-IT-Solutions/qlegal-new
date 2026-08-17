import { render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ChatbotWidgetLoader } from "./chatbot-widget-loader"

vi.mock("@/features/home/chatbot/components/chatbot-widget", () => ({
	ChatbotWidget: () => <div data-testid="chatbot-widget">Chatbot loaded</div>,
}))

describe("ChatbotWidgetLoader", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("loads the chatbot after the initial render", async () => {
		let releaseIdle: (() => void) | undefined
		vi.stubGlobal("requestIdleCallback", (callback: IdleRequestCallback) => {
			releaseIdle = () => callback({ didTimeout: false, timeRemaining: () => 50 })
			return 1
		})
		vi.stubGlobal("cancelIdleCallback", vi.fn())

		render(<ChatbotWidgetLoader />)

		expect(screen.queryByTestId("chatbot-widget")).not.toBeInTheDocument()
		releaseIdle?.()
		await waitFor(() => expect(screen.getByTestId("chatbot-widget")).toBeInTheDocument())
	})
})
