import { keywordOverlapScore } from "./knowledge-index.service"

// Mock the problematic dependencies before importing the service
jest.mock("@/config/env.config", () => ({
	env: {
		CHATBOT_OPENAI_API_KEY: "",
		CHATBOT_EMBEDDING_MODEL: "text-embedding-3-small",
		CHATBOT_OPENAI_MODEL: "gpt-4",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

describe("keywordOverlapScore", () => {
	it("scores an exact-ish question match above the 0.6 threshold", () => {
		const score = keywordOverlapScore("Is creating an account free?", "is creating an account free")
		expect(score).toBeGreaterThanOrEqual(0.6)
	})

	it("scores unrelated text at 0", () => {
		const score = keywordOverlapScore("what is the weather today", "is creating an account free")
		expect(score).toBe(0)
	})

	it("ignores stop words and short tokens", () => {
		const score = keywordOverlapScore("what is it", "what is it")
		expect(score).toBe(0)
	})
})
