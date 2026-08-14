import { HttpException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { truncate, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { TicketingService } from "./ticketing.service"

jest.mock("@repo/contracts", () => {
	const schema = { parse: (value: unknown) => value }
	return {
		CreateTicketingAttachmentResultSchema: schema,
		CreateTicketingCommentResultSchema: schema,
		GetTicketingTicketResultSchema: schema,
		ListTicketingAttachmentsResultSchema: schema,
		ListTicketingCommentsResultSchema: schema,
		ListTicketingTicketsResultSchema: schema,
		TicketingProjectSchema: schema,
		TicketingTicketSchema: schema,
		UpdateTicketingCommentResultSchema: schema,
		UpdateTicketingTicketResultSchema: schema,
	}
})

jest.mock("@/config/env.config", () => ({
	env: {
		TICKETING_API_URL: "https://ticketing.example.test/",
		SEED_API_KEY: `qtk_live_${"a".repeat(43)}`,
	},
}))

const projectId = "2df72e39-fc49-498c-9d84-78e00e15b6a5"
const ticketId = "9a73e5fa-0ee0-4db1-a449-4608f1240c9c"
const requesterId = "5ebea0ff-8b66-4b5e-ac87-e6b3ecdc3715"

function fullTicket() {
	return {
		id: ticketId,
		ticketNumber: 42,
		title: "Unable to archive record",
		description: "Archiving the record returns an error.",
		status: "pending",
		priority: "normal",
		category: "Software",
		department: null,
		location: null,
		dueDate: null,
		projectId,
		requesterId,
		assigneeId: null,
		resolvedAt: null,
		createdAt: "2026-08-14T00:00:00.000Z",
		updatedAt: "2026-08-14T00:00:00.000Z",
	}
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	})
}

describe("TicketingService", () => {
	const originalFetch = global.fetch

	afterEach(() => {
		global.fetch = originalFetch
		jest.restoreAllMocks()
	})

	it("locks list requests to QLEGAL and sends the server-side Bearer key", async () => {
		const fetchMock = jest.fn().mockResolvedValue(
			jsonResponse({
				data: {
					project: { id: projectId, code: "QLEGAL", title: "QLegal" },
					tickets: [fullTicket()],
				},
			})
		)
		global.fetch = fetchMock

		const result = await new TicketingService().listTickets({ limit: 25 })

		expect(result.project.code).toBe("QLEGAL")
		expect(result.tickets).toHaveLength(1)
		expect(fetchMock).toHaveBeenCalledTimes(1)
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
		expect(url).toBe("https://ticketing.example.test/api/v1/projects/QLEGAL/tickets?limit=25")
		expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer qtk_live_${"a".repeat(43)}`)
		expect(init.signal).toBeInstanceOf(AbortSignal)
	})

	it("follows a compact create response with a detail request", async () => {
		const fetchMock = jest
			.fn()
			.mockResolvedValueOnce(
				jsonResponse(
					{
						data: {
							ticket: {
								id: ticketId,
								ticketNumber: 42,
								status: "pending",
								priority: "normal",
								createdAt: "2026-08-14T00:00:00.000Z",
							},
							project: { id: projectId, code: "QLEGAL", title: "QLegal" },
						},
					},
					201
				)
			)
			.mockResolvedValueOnce(
				jsonResponse({
					data: {
						ticket: fullTicket(),
						project: { id: projectId, name: "QLEGAL", title: "QLegal" },
					},
				})
			)
		global.fetch = fetchMock

		const result = await new TicketingService().createTicket({
			title: "Unable to archive record",
			description: "Archiving the record returns an error.",
			priority: "normal",
			category: "Software",
		})

		expect(result.ticket.description).toContain("returns an error")
		expect(result.project.code).toBe("QLEGAL")
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe("POST")
		expect(fetchMock.mock.calls[1]?.[0]).toBe(
			`https://ticketing.example.test/api/v1/projects/QLEGAL/tickets/${ticketId}`
		)
	})

	it("maps upstream API-key authorization failures to a gateway error", async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValue(
				jsonResponse(
					{ error: { code: "FORBIDDEN", message: "This API key cannot access QLEGAL." } },
					403
				)
			)

		await new TicketingService().listTickets({ limit: 50 }).catch(error => {
			expect(error).toBeInstanceOf(HttpException)
			expect((error as HttpException).getStatus()).toBe(502)
		})
	})

	it("streams files larger than 10 MiB without setting a manual Content-Type boundary", async () => {
		global.fetch = jest.fn().mockResolvedValue(
			jsonResponse(
				{
					data: {
						attachment: {
							id: "f599bfa9-f851-4adc-8da2-f2006348667b",
							filename: "evidence.pdf",
							mimeType: "application/pdf",
							size: 3,
							createdAt: "2026-08-14T00:00:00.000Z",
						},
					},
				},
				201
			)
		)

		const size = 10 * 1024 * 1024 + 1
		const temporaryPath = join(tmpdir(), `${randomUUID()}.upload`)
		await writeFile(temporaryPath, "")
		await truncate(temporaryPath, size)

		try {
			await new TicketingService().uploadTicketAttachment(ticketId, {
				originalname: "evidence.pdf",
				mimetype: "application/pdf",
				size,
				path: temporaryPath,
			})

			const [, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit]
			expect(init.body).toBeInstanceOf(FormData)
			expect(new Headers(init.headers).has("Content-Type")).toBe(false)
			const forwardedFile = (init.body as FormData).get("file") as Blob & { name: string }
			expect(forwardedFile.name).toBe("evidence.pdf")
			expect(forwardedFile.size).toBe(size)
			expect(forwardedFile.type).toBe("application/pdf")
		} finally {
			await unlink(temporaryPath)
		}
	})
})
