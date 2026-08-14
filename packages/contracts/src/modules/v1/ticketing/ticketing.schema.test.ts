import { describe, expect, it } from "vitest"

import {
	CreateTicketingCommentInputSchema,
	CreateTicketingTicketInputSchema,
	GetTicketingTicketResultSchema,
	UpdateTicketingTicketInputSchema,
} from "./ticketing.schema.js"

const uuid = "9a73e5fa-0ee0-4db1-a449-4608f1240c9c"

describe("Ticketing schemas", () => {
	it("accepts the documented create-ticket fields", () => {
		expect(
			CreateTicketingTicketInputSchema.parse({
				title: "Unable to archive record",
				description: "Archiving the record returns an error.",
				priority: "normal",
				category: "Software",
				department: "Records",
				location: "Main Office",
				dueDate: "2026-08-20",
			})
		).toMatchObject({ priority: "normal", dueDate: "2026-08-20" })
	})

	it("rejects caller-controlled project and requester fields", () => {
		expect(
			CreateTicketingTicketInputSchema.safeParse({
				title: "Unable to archive record",
				description: "Archiving the record returns an error.",
				category: "Software",
				projectId: uuid,
				requesterId: uuid,
			}).success
		).toBe(false)
	})

	it("requires at least one editable field in addition to the ticket id", () => {
		expect(UpdateTicketingTicketInputSchema.safeParse({ ticketId: uuid }).success).toBe(false)
		expect(
			UpdateTicketingTicketInputSchema.safeParse({ ticketId: uuid, status: "ongoing" }).success
		).toBe(true)
	})

	it("uses an empty due date to clear the upstream value", () => {
		const result = UpdateTicketingTicketInputSchema.parse({ ticketId: uuid, dueDate: "" })
		expect(result.dueDate).toBe("")
	})

	it("accepts a nested reply id and enforces the comment length", () => {
		expect(
			CreateTicketingCommentInputSchema.safeParse({
				ticketId: uuid,
				parentCommentId: uuid,
				body: "Confirmed, thank you.",
			}).success
		).toBe(true)
		expect(
			CreateTicketingCommentInputSchema.safeParse({ ticketId: uuid, body: "x".repeat(3001) })
				.success
		).toBe(false)
	})

	it("accepts enriched detail fields while keeping them optional", () => {
		const result = GetTicketingTicketResultSchema.safeParse({
			project: { id: uuid, code: "QLEGAL", title: "QLegal" },
			ticket: {
				id: uuid,
				ticketNumber: 42,
				title: "Unable to archive record",
				description: "Archiving the record returns an error.",
				status: "pending",
				priority: "normal",
				category: "Software",
				department: null,
				location: null,
				dueDate: null,
				requesterId: uuid,
				assigneeId: null,
				createdAt: "2026-08-14T00:00:00.000Z",
				updatedAt: "2026-08-14T00:00:00.000Z",
			},
		})

		expect(result.success).toBe(true)
	})
})
