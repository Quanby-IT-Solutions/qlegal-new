import { ChatbotOpenAiClient } from "./openai.client"

jest.mock("@/config/env.config", () => ({
	env: {
		CHATBOT_OPENAI_API_KEY: undefined,
		CHATBOT_OPENAI_MODEL: "gpt-4-vision",
		CHATBOT_EMBEDDING_MODEL: "text-embedding-3-large",
	},
}))

describe("ChatbotOpenAiClient", () => {
	it("reports not configured when CHATBOT_OPENAI_API_KEY is unset", () => {
		const client = new ChatbotOpenAiClient()
		expect(client.isConfigured()).toBe(false)
	})

	it("rejects extractTextFromImage when not configured", async () => {
		const client = new ChatbotOpenAiClient()
		await expect(client.extractTextFromImage("Zm9v", "image/png")).rejects.toThrow(
			"Chatbot OpenAI client is not configured"
		)
	})
})
