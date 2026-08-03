import { Test, type TestingModule } from "@nestjs/testing"

import { db } from "@/common/database/database.client"

import { ContentFilterService } from "./content-filter.service"
import { normalize } from "./normalize"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("@repo/db/schema", () => ({
	messageFilterTerms: {
		normalized: "normalized",
		category: "category",
		action: "action",
		isActive: "isActive",
	},
}))

const mockDb = db as unknown as {
	select: jest.Mock
}

function setupTerms(
	rows: Array<{ normalized: string; category: string; action: "mask" | "block" }>
) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValue({ from })
	return { from, where }
}

describe("normalize", () => {
	it.each([
		["t1wala", "tiwala"],
		["t i w a l a", "tiwala"],
		["t.i.w.a.l.a", "tiwala"],
		["tíwala", "tiwala"],
		["tiiiwala", "tiwala"],
		["twala", "twala"],
	])("normalizes %s to %s", (input, expected) => {
		expect(normalize(input)).toBe(expected)
	})
})

describe("ContentFilterService", () => {
	let service: ContentFilterService

	beforeEach(async () => {
		jest.clearAllMocks()
		setupTerms([
			{ normalized: "tiwala", category: "competitor", action: "block" },
			{ normalized: "badword", category: "profanity", action: "mask" },
			{ normalized: "ass", category: "profanity", action: "mask" },
			{ normalized: "anal", category: "profanity", action: "mask" },
		])

		const module: TestingModule = await Test.createTestingModule({
			providers: [ContentFilterService],
		}).compile()

		service = module.get(ContentFilterService)
		await service.refresh()
	})

	it("blocks competitor terms", () => {
		const verdict = service.scan("I trust tiwala")

		expect(verdict.blocked).toEqual([{ term: "tiwala", category: "competitor" }])
		expect(verdict.masked).toBe(false)
		expect(verdict.maskedText).toBe("I trust tiwala")
	})

	it("masks profanity while preserving clean words", () => {
		const verdict = service.scan("you badword")

		expect(verdict.blocked).toEqual([])
		expect(verdict.masked).toBe(true)
		expect(verdict.maskedText).toBe("you *******")
	})

	it("aligns masks to the original text after normalization", () => {
		const verdict = service.scan("you baaadword")

		expect(verdict.masked).toBe(true)
		expect(verdict.maskedText).toBe("you *********")
	})

	it("returns a clean verdict for clean messages", () => {
		const verdict = service.scan("hello from qlegal")

		expect(verdict).toEqual({
			blocked: [],
			masked: false,
			maskedText: "hello from qlegal",
		})
	})

	it("does not mask substrings for profanity boundary matches", () => {
		expect(service.scan("class analysis")).toEqual({
			blocked: [],
			masked: false,
			maskedText: "class analysis",
		})
	})

	it("refreshes active terms from the database", async () => {
		setupTerms([{ normalized: "newterm", category: "competitor", action: "block" }])

		await service.refresh()

		expect(service.scan("newterm").blocked).toEqual([{ term: "newterm", category: "competitor" }])
		expect(service.scan("tiwala").blocked).toEqual([])
	})

	it("does not throw when the database is unavailable during module init", async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [ContentFilterService],
		}).compile()
		const fresh = module.get(ContentFilterService)

		mockDb.select.mockImplementation(() => {
			throw new Error("connect ECONNREFUSED")
		})

		await expect(fresh.onModuleInit()).resolves.toBeUndefined()
		expect(fresh.scan("anything").blocked).toEqual([])
	})
})
