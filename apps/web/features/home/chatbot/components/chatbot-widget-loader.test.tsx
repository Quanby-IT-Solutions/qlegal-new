import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/features/home/chatbot/components/chatbot-widget", () => ({
	ChatbotWidget: () => <div data-testid="chatbot-widget">Chatbot loaded</div>,
}))

import { ChatbotWidgetLoader } from "./chatbot-widget-loader"

describe("ChatbotWidgetLoader", () => {
	it("loads the chatbot after the initial render", async () => {
		render(<ChatbotWidgetLoader />)

		expect(screen.queryByTestId("chatbot-widget")).not.toBeInTheDocument()
		await waitFor(() => expect(screen.getByTestId("chatbot-widget")).toBeInTheDocument())
	})
})
