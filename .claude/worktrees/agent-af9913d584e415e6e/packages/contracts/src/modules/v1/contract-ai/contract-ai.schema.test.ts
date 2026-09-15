import { describe, expect, it } from "vitest"

import { BOUNDED_JSON_RECORD_MAX_KEYS } from "../shared/schemas.js"
import { AgenticSummarizeInputSchema, AiGenerateInputSchema } from "./contract-ai.schema.js"

describe("AiGenerateInputSchema", () => {
	it("accepts sampled contract generation parameters", () => {
		const result = AiGenerateInputSchema.safeParse({
			templateType: "contract-of-lease",
			parameters: {
				lessorName: "Ada",
				monthlyRentPhp: 25000,
				autoRenew: false,
			},
			language: "en",
		})

		expect(result.success).toBe(true)
	})

	it("rejects generation parameters over the key-count cap", () => {
		const result = AiGenerateInputSchema.safeParse({
			templateType: "contract-of-lease",
			parameters: Object.fromEntries(
				Array.from({ length: BOUNDED_JSON_RECORD_MAX_KEYS + 1 }, (_, index) => [
					`field_${index}`,
					"value",
				])
			),
		})

		expect(result.success).toBe(false)
	})
})

describe("AgenticSummarizeInputSchema", () => {
	it("accepts sampled appointment and ENP context", () => {
		const result = AgenticSummarizeInputSchema.safeParse({
			appointment: {
				id: "appointment-1",
				notarizationType: "jurat",
				documentsCount: 2,
			},
			enpUser: {
				id: "enp-1",
				city: "Makati",
			},
		})

		expect(result.success).toBe(true)
	})

	it("rejects unsupported context values", () => {
		const result = AgenticSummarizeInputSchema.safeParse({
			appointment: {
				id: "appointment-1",
				scheduledAt: new Date(),
			},
			enpUser: {
				id: "enp-1",
			},
		})

		expect(result.success).toBe(false)
	})
})
