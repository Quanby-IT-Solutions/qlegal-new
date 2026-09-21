import { describe, expect, it } from "vitest"

import type { Ticket } from "@repo/contracts"

import { buildUserTicketTimeline } from "@/features/tickets/components/user-ticket-detail"
import { ticketRowClass } from "@/features/tickets/components/user-ticket-table"

function createTicket(overrides: Partial<Ticket> = {}): Ticket {
	return {
		id: 42,
		ticketCode: "ACCT-42-TICKET",
		category: "account",
		name: "Ada Lovelace",
		email: "ada@example.com",
		subject: "Account access",
		priority: "medium",
		concern: "I need help accessing my account.",
		status: "in_progress",
		authorId: "user-1",
		firstViewedAt: null,
		firstViewedByUserId: null,
		isUnread: false,
		createdAt: new Date("2026-09-01T10:00:00.000Z"),
		updatedAt: new Date("2026-09-02T10:00:00.000Z"),
		...overrides,
	}
}

describe("user ticket table and detail helpers", () => {
	it("uses the exact row class priority from the submit ticket redesign brief", () => {
		expect(ticketRowClass(createTicket({ id: 7 }), 7)).toBe(
			"border-l-primary bg-primary/5 hover:bg-primary/10 border-l-2"
		)
		expect(ticketRowClass(createTicket({ isUnread: true }), null)).toBe(
			"bg-sky-50/70 hover:bg-sky-50 dark:bg-sky-950/20"
		)
		expect(ticketRowClass(createTicket({ status: "resolved" }), null)).toBe(
			"bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-950/20"
		)
	})

	it("builds the full ticket timeline in descending date order", () => {
		const timeline = buildUserTicketTimeline(
			createTicket({
				status: "resolved",
				firstViewedAt: "2026-09-01T12:00:00.000Z",
				updatedAt: new Date("2026-09-01T15:00:00.000Z"),
				timeline: [
					{
						type: "submitted",
						label: "Ticket submitted",
						occurredAt: "2026-09-01T10:00:00.000Z",
					},
					{
						type: "status",
						label: "Status: Received",
						occurredAt: "2026-09-01T10:00:00.000Z",
						from: null,
						to: "received",
					},
					{
						type: "viewed",
						label: "Viewed by support",
						occurredAt: "2026-09-01T12:00:00.000Z",
						actorUserId: "admin_1",
					},
					{
						type: "status",
						label: "Status: In progress",
						occurredAt: "2026-09-01T13:00:00.000Z",
						from: "received",
						to: "in_progress",
					},
					{
						type: "status",
						label: "Status: Resolved",
						occurredAt: "2026-09-01T15:00:00.000Z",
						from: "in_progress",
						to: "resolved",
					},
				],
			})
		)

		expect(timeline.map(item => item.label)).toEqual([
			"Status: Resolved",
			"Status: In progress",
			"Viewed by support",
			"Status: Received",
			"Ticket submitted",
		])
		expect(timeline.map(item => item.occurredAt)).toEqual([
			"2026-09-01T15:00:00.000Z",
			"2026-09-01T13:00:00.000Z",
			"2026-09-01T12:00:00.000Z",
			"2026-09-01T10:00:00.000Z",
			"2026-09-01T10:00:00.000Z",
		])
	})
})
