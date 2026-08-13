import { describe, expect, it } from "vitest"

import { EXAM_ANSWER_MAX_COUNT, SubmitExamInputSchema } from "./cert-exam.schema.js"

describe("SubmitExamInputSchema", () => {
	it("accepts sampled bounded answer maps", () => {
		const result = SubmitExamInputSchema.safeParse({
			attemptId: "attempt-1",
			answers: {
				question_1: "A",
				question_2: "B",
			},
		})

		expect(result.success).toBe(true)
	})

	it("rejects answer maps over the key-count cap", () => {
		const result = SubmitExamInputSchema.safeParse({
			attemptId: "attempt-1",
			answers: Object.fromEntries(
				Array.from({ length: EXAM_ANSWER_MAX_COUNT + 1 }, (_, index) => [
					`question_${index}`,
					"A",
				])
			),
		})

		expect(result.success).toBe(false)
	})
})
