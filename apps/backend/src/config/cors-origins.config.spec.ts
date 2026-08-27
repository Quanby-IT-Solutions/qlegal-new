import { parseCorsOrigins } from "./cors-origins.config"

describe("parseCorsOrigins", () => {
	it("trims valid origins without changing their order", () => {
		expect(
			parseCorsOrigins(" https://app.example.com , http://localhost:3001 ", "development")
		).toEqual(["https://app.example.com", "http://localhost:3001"])
	})

	it("rejects empty origin entries from stray commas", () => {
		expect(() => parseCorsOrigins("https://app.example.com,", "development")).toThrow(
			"CORS_ORIGINS contains an empty origin"
		)
	})

	it("rejects wildcard origins", () => {
		expect(() => parseCorsOrigins("https://app.example.com,*", "development")).toThrow(
			"CORS_ORIGINS must not contain wildcard origin '*'"
		)
	})

	it("rejects non-https origins in production", () => {
		expect(() => parseCorsOrigins("http://app.example.com", "production")).toThrow(
			"CORS_ORIGINS production origin must use https"
		)
	})

	it("allows non-https origins outside production for local development", () => {
		expect(parseCorsOrigins("http://localhost:3001", "development")).toEqual([
			"http://localhost:3001",
		])
	})
})
