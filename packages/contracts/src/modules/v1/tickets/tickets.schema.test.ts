import { describe, expect, it } from "vitest"

import { CreateTicketSchema } from "./tickets.schema.js"

describe("CreateTicketSchema", () => {
	it("accepts a ticket concern up to 5000 characters", () => {
		const result = CreateTicketSchema.safeParse({
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Document question",
			priority: "medium",
			concern: "x".repeat(5000),
		})

		expect(result.success).toBe(true)
	})

	it("rejects a ticket concern over 5000 characters", () => {
		const result = CreateTicketSchema.safeParse({
			name: "Ada Lovelace",
			email: "ada@example.test",
			subject: "Document question",
			priority: "medium",
			concern: "x".repeat(5001),
		})

		expect(result.success).toBe(false)
	})
})
