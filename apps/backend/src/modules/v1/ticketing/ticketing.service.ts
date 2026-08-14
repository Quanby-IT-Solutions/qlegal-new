import {
	BadGatewayException,
	GatewayTimeoutException,
	HttpException,
	Injectable,
	Logger,
	OnModuleInit,
	ServiceUnavailableException,
} from "@nestjs/common"
import { openAsBlob } from "node:fs"

import {
	CreateTicketingAttachmentResultSchema,
	CreateTicketingCommentResultSchema,
	GetTicketingTicketResultSchema,
	ListTicketingAttachmentsResultSchema,
	ListTicketingCommentsResultSchema,
	ListTicketingTicketsResultSchema,
	TicketingProjectSchema,
	TicketingTicketSchema,
	UpdateTicketingCommentResultSchema,
	UpdateTicketingTicketResultSchema,
} from "@repo/contracts"

import { type V1Inputs, type V1Outputs } from "@/config/contract-types"
import { env } from "@/config/env.config"

const TICKETING_PROJECT_CODE = "QLEGAL"
const TICKETING_REQUEST_TIMEOUT_MS = 30_000
const TICKETING_UPLOAD_TIMEOUT_MS = 300_000

export interface TicketingUploadFile {
	path: string
	originalname: string
	mimetype: string
	size: number
}

type ListTicketsInput = V1Inputs["ticketing"]["listTickets"]
type GetTicketInput = V1Inputs["ticketing"]["getTicket"]
type CreateTicketInput = V1Inputs["ticketing"]["createTicket"]
type UpdateTicketInput = V1Inputs["ticketing"]["updateTicket"]
type DeleteTicketInput = V1Inputs["ticketing"]["deleteTicket"]
type ListCommentsInput = V1Inputs["ticketing"]["listComments"]
type CreateCommentInput = V1Inputs["ticketing"]["createComment"]
type UpdateCommentInput = V1Inputs["ticketing"]["updateComment"]
type DeleteCommentInput = V1Inputs["ticketing"]["deleteComment"]
type ListTicketAttachmentsInput = V1Inputs["ticketing"]["listTicketAttachments"]
type ListCommentAttachmentsInput = V1Inputs["ticketing"]["listCommentAttachments"]

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord | null {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? (value as JsonRecord)
		: null
}

@Injectable()
export class TicketingService implements OnModuleInit {
	private readonly logger = new Logger(TicketingService.name)

	onModuleInit(): void {
		if (!env.TICKETING_API_URL?.trim() || !env.SEED_API_KEY?.trim()) {
			this.logger.warn(
				"Ticketing integration is disabled; configure TICKETING_API_URL and SEED_API_KEY"
			)
		}
	}

	private configuration(): { baseUrl: string; apiKey: string } {
		const baseUrl = env.TICKETING_API_URL?.trim().replace(/\/+$/, "")
		const apiKey = env.SEED_API_KEY?.trim()
		if (!baseUrl || !apiKey) {
			throw new ServiceUnavailableException("Ticketing integration is not configured")
		}
		return { baseUrl, apiKey }
	}

	private projectPath(path = ""): string {
		return `/api/v1/projects/${TICKETING_PROJECT_CODE}${path}`
	}

	private async request(
		path: string,
		init: RequestInit,
		timeoutMs = TICKETING_REQUEST_TIMEOUT_MS
	): Promise<Response> {
		const { baseUrl, apiKey } = this.configuration()
		const headers = new Headers(init.headers)
		headers.set("Authorization", `Bearer ${apiKey}`)
		if (!headers.has("Accept")) headers.set("Accept", "application/json")

		let response: Response
		try {
			response = await fetch(`${baseUrl}${path}`, {
				...init,
				headers,
				signal: init.signal ?? AbortSignal.timeout(timeoutMs),
			})
		} catch (error) {
			this.logger.error(
				`Ticketing ${init.method ?? "GET"} ${path} failed: ${error instanceof Error ? error.message : String(error)}`
			)
			if (error instanceof Error && error.name === "TimeoutError") {
				throw new GatewayTimeoutException("Ticketing request timed out")
			}
			throw new BadGatewayException("Ticketing service is unavailable")
		}

		if (!response.ok) {
			await this.throwUpstreamError(response)
		}
		return response
	}

	private async throwUpstreamError(response: Response): Promise<never> {
		const payload = await response.json().catch(() => null)
		const root = asRecord(payload)
		const error = asRecord(root?.["error"])
		const message =
			(typeof error?.["message"] === "string" && error["message"]) || "Ticketing request failed"
		const code = typeof error?.["code"] === "string" ? error["code"] : "TICKETING_ERROR"
		const safeClientStatuses = new Set([400, 404, 409, 413, 415, 422, 429])
		const status = safeClientStatuses.has(response.status) ? response.status : 502

		throw new HttpException({ message, code }, status)
	}

	private async requestData(
		path: string,
		init: RequestInit = {},
		timeoutMs = TICKETING_REQUEST_TIMEOUT_MS
	): Promise<JsonRecord> {
		const response = await this.request(path, init, timeoutMs)
		const payload = await response.json().catch(() => null)
		const data = asRecord(asRecord(payload)?.["data"])
		if (!data) {
			throw new BadGatewayException("Ticketing returned an invalid JSON response")
		}
		return data
	}

	private jsonInit(method: "POST" | "PATCH", body: JsonRecord): RequestInit {
		return {
			method,
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		}
	}

	private normalizeProject(value: unknown) {
		const project = asRecord(value)
		if (!project) throw new BadGatewayException("Ticketing returned an invalid project")
		return TicketingProjectSchema.parse({
			id: project["id"],
			code: project["code"] ?? project["name"],
			title: project["title"],
		})
	}

	async listTickets(input: ListTicketsInput): Promise<V1Outputs["ticketing"]["listTickets"]> {
		const query = new URLSearchParams({ limit: String(input.limit) })
		const data = await this.requestData(this.projectPath(`/tickets?${query}`))
		return ListTicketingTicketsResultSchema.parse({
			project: this.normalizeProject(data["project"]),
			tickets: Array.isArray(data["tickets"])
				? data["tickets"].map(ticket => TicketingTicketSchema.parse(ticket))
				: data["tickets"],
		})
	}

	async getTicket(input: GetTicketInput): Promise<V1Outputs["ticketing"]["getTicket"]> {
		const data = await this.requestData(
			this.projectPath(`/tickets/${encodeURIComponent(input.ticketId)}`)
		)
		return GetTicketingTicketResultSchema.parse({
			ticket: data["ticket"],
			project: this.normalizeProject(data["project"]),
			requester: data["requester"],
			assignee: data["assignee"],
			history: data["history"],
		})
	}

	async createTicket(input: CreateTicketInput): Promise<V1Outputs["ticketing"]["createTicket"]> {
		const data = await this.requestData(this.projectPath("/tickets"), this.jsonInit("POST", input))
		const created = asRecord(data["ticket"])
		const ticketId = typeof created?.["id"] === "string" ? created["id"] : null
		if (!ticketId) {
			throw new BadGatewayException("Ticketing returned an invalid created ticket")
		}

		// Ticketing's POST response is deliberately compact. Follow it with GET so
		// every create consumer receives the same complete ticket shape as details.
		const detail = await this.getTicket({ ticketId })
		return {
			ticket: detail.ticket,
			project: detail.project,
		}
	}

	async updateTicket(input: UpdateTicketInput): Promise<V1Outputs["ticketing"]["updateTicket"]> {
		const { ticketId, ...updates } = input
		const data = await this.requestData(
			this.projectPath(`/tickets/${encodeURIComponent(ticketId)}`),
			this.jsonInit("PATCH", updates)
		)
		return UpdateTicketingTicketResultSchema.parse({ ticket: data["ticket"] })
	}

	async deleteTicket(_input: DeleteTicketInput): Promise<V1Outputs["ticketing"]["deleteTicket"]> {
		await this.request(this.projectPath(`/tickets/${encodeURIComponent(_input.ticketId)}`), {
			method: "DELETE",
		})
		return { success: true }
	}

	async listComments(input: ListCommentsInput): Promise<V1Outputs["ticketing"]["listComments"]> {
		const data = await this.requestData(
			this.projectPath(`/tickets/${encodeURIComponent(input.ticketId)}/comments`)
		)
		return ListTicketingCommentsResultSchema.parse({ comments: data["comments"] })
	}

	async createComment(input: CreateCommentInput): Promise<V1Outputs["ticketing"]["createComment"]> {
		const { ticketId, ...comment } = input
		const data = await this.requestData(
			this.projectPath(`/tickets/${encodeURIComponent(ticketId)}/comments`),
			this.jsonInit("POST", comment)
		)
		return CreateTicketingCommentResultSchema.parse({ comment: data["comment"] })
	}

	async updateComment(input: UpdateCommentInput): Promise<V1Outputs["ticketing"]["updateComment"]> {
		const { ticketId, commentId, ...comment } = input
		const data = await this.requestData(
			this.projectPath(
				`/tickets/${encodeURIComponent(ticketId)}/comments/${encodeURIComponent(commentId)}`
			),
			this.jsonInit("PATCH", comment)
		)
		return UpdateTicketingCommentResultSchema.parse({ comment: data["comment"] })
	}

	async deleteComment(input: DeleteCommentInput): Promise<V1Outputs["ticketing"]["deleteComment"]> {
		await this.request(
			this.projectPath(
				`/tickets/${encodeURIComponent(input.ticketId)}/comments/${encodeURIComponent(input.commentId)}`
			),
			{ method: "DELETE" }
		)
		return { success: true }
	}

	async listTicketAttachments(
		input: ListTicketAttachmentsInput
	): Promise<V1Outputs["ticketing"]["listTicketAttachments"]> {
		const data = await this.requestData(
			this.projectPath(`/tickets/${encodeURIComponent(input.ticketId)}/attachments`)
		)
		return ListTicketingAttachmentsResultSchema.parse({ attachments: data["attachments"] })
	}

	async listCommentAttachments(
		input: ListCommentAttachmentsInput
	): Promise<V1Outputs["ticketing"]["listCommentAttachments"]> {
		const data = await this.requestData(
			this.projectPath(
				`/tickets/${encodeURIComponent(input.ticketId)}/comments/${encodeURIComponent(input.commentId)}/attachments`
			)
		)
		return ListTicketingAttachmentsResultSchema.parse({ attachments: data["attachments"] })
	}

	private async upload(path: string, file: TicketingUploadFile) {
		const formData = new FormData()
		const contentType = file.mimetype || "application/octet-stream"
		const blob = await openAsBlob(file.path, { type: contentType })
		formData.append("file", blob, file.originalname || "attachment")
		const data = await this.requestData(
			path,
			{ method: "POST", body: formData },
			TICKETING_UPLOAD_TIMEOUT_MS
		)
		return CreateTicketingAttachmentResultSchema.parse({ attachment: data["attachment"] })
	}

	uploadTicketAttachment(ticketId: string, file: TicketingUploadFile) {
		return this.upload(
			this.projectPath(`/tickets/${encodeURIComponent(ticketId)}/attachments`),
			file
		)
	}

	uploadCommentAttachment(ticketId: string, commentId: string, file: TicketingUploadFile) {
		return this.upload(
			this.projectPath(
				`/tickets/${encodeURIComponent(ticketId)}/comments/${encodeURIComponent(commentId)}/attachments`
			),
			file
		)
	}

	downloadTicketAttachment(ticketId: string, attachmentId: string): Promise<Response> {
		return this.request(
			this.projectPath(
				`/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(attachmentId)}`
			),
			{ method: "GET", headers: { Accept: "*/*" } }
		)
	}

	downloadCommentAttachment(
		ticketId: string,
		commentId: string,
		attachmentId: string
	): Promise<Response> {
		return this.request(
			this.projectPath(
				`/tickets/${encodeURIComponent(ticketId)}/comments/${encodeURIComponent(commentId)}/attachments/${encodeURIComponent(attachmentId)}`
			),
			{ method: "GET", headers: { Accept: "*/*" } }
		)
	}
}
