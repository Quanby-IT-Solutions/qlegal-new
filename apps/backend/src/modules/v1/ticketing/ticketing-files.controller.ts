import {
	BadRequestException,
	Controller,
	Get,
	Injectable,
	Logger,
	Param,
	ParseUUIDPipe,
	Post,
	Res,
	UploadedFile,
	UseGuards,
	UseInterceptors,
	type CallHandler,
	type ExecutionContext,
	type NestInterceptor,
} from "@nestjs/common"
import { FileInterceptor } from "@nestjs/platform-express"
import { randomUUID } from "node:crypto"
import { unlink } from "node:fs/promises"
import * as os from "node:os"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream as NodeReadableStream } from "node:stream/web"
import type { Express, Response } from "express"
import { diskStorage } from "multer"
import { Observable } from "rxjs"

import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { TicketingService } from "./ticketing.service"

const SAFE_INLINE_TICKETING_MIME_TYPES = new Set([
	"application/pdf",
	"image/avif",
	"image/gif",
	"image/jpeg",
	"image/png",
	"image/webp",
	"text/plain",
	"video/mp4",
	"video/ogg",
	"video/quicktime",
	"video/webm",
])

export function sanitizeUpstreamContentDisposition(value: string | null): string | null {
	if (!value) return null
	const trimmed = value.trim()
	if (trimmed.length === 0 || trimmed.length > 1024) return null
	if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null
	if (!/^(?:inline|attachment)(?:\s*;|$)/i.test(trimmed)) return null
	return trimmed
}

export function secureTicketingDownloadHeaders(
	contentTypeValue: string | null,
	contentDispositionValue: string | null
): { contentType: string; contentDisposition: string | null } {
	const contentType = contentTypeValue?.trim() || "application/octet-stream"
	const mediaType = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? ""
	const contentDisposition = sanitizeUpstreamContentDisposition(contentDispositionValue)

	if (SAFE_INLINE_TICKETING_MIME_TYPES.has(mediaType)) {
		return { contentType, contentDisposition }
	}

	return {
		contentType: "application/octet-stream",
		contentDisposition: contentDisposition
			? contentDisposition.replace(/^inline\b/i, "attachment")
			: "attachment",
	}
}

export const ticketingUploadOptions = {
	storage: diskStorage({
		destination: (_request, _file, callback) => callback(null, os.tmpdir()),
		filename: (_request, _file, callback) => callback(null, `${randomUUID()}.upload`),
	}),
	// Busboy emits `partsLimit` when the count reaches the configured value.
	// Two therefore permits the one expected file part and rejects any next part.
	limits: { fields: 0, files: 1, parts: 2 },
}

@Injectable()
export class TicketingUploadCleanupInterceptor implements NestInterceptor {
	private readonly logger = new Logger(TicketingUploadCleanupInterceptor.name)

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		const request = context.switchToHttp().getRequest<{ file?: Express.Multer.File }>()
		let cleanupPromise: Promise<void> | undefined

		const cleanup = () => {
			const temporaryPath = request.file?.path
			if (!temporaryPath) return Promise.resolve()

			cleanupPromise ??= unlink(temporaryPath).catch(error => {
				this.logger.warn(
					`Failed to remove a temporary Ticketing upload: ${error instanceof Error ? error.message : String(error)}`
				)
			})
			return cleanupPromise
		}

		return new Observable(subscriber => {
			const subscription = next.handle().subscribe({
				next: value => subscriber.next(value),
				error: error => {
					void cleanup().then(() => subscriber.error(error))
				},
				complete: () => {
					void cleanup().then(() => subscriber.complete())
				},
			})

			return () => {
				subscription.unsubscribe()
				void cleanup()
			}
		})
	}
}

@Controller({ path: "ticketing/tickets", version: "1" })
@UseGuards(QlegalSessionGuard)
export class TicketingFilesController {
	constructor(private readonly ticketingService: TicketingService) {}

	private requireFile(file: Express.Multer.File | undefined): Express.Multer.File {
		if (!file || file.size <= 0) {
			throw new BadRequestException("Multipart field `file` must contain a non-empty file")
		}
		return file
	}

	@Post(":ticketId/attachments")
	@UseInterceptors(
		TicketingUploadCleanupInterceptor,
		FileInterceptor("file", ticketingUploadOptions)
	)
	uploadTicketAttachment(
		@Param("ticketId", new ParseUUIDPipe({ version: "4" })) ticketId: string,
		@UploadedFile() file: Express.Multer.File | undefined
	) {
		return this.ticketingService.uploadTicketAttachment(ticketId, this.requireFile(file))
	}

	@Post(":ticketId/comments/:commentId/attachments")
	@UseInterceptors(
		TicketingUploadCleanupInterceptor,
		FileInterceptor("file", ticketingUploadOptions)
	)
	uploadCommentAttachment(
		@Param("ticketId", new ParseUUIDPipe({ version: "4" })) ticketId: string,
		@Param("commentId", new ParseUUIDPipe({ version: "4" })) commentId: string,
		@UploadedFile() file: Express.Multer.File | undefined
	) {
		return this.ticketingService.uploadCommentAttachment(
			ticketId,
			commentId,
			this.requireFile(file)
		)
	}

	@Get(":ticketId/attachments/:attachmentId")
	async downloadTicketAttachment(
		@Param("ticketId", new ParseUUIDPipe({ version: "4" })) ticketId: string,
		@Param("attachmentId", new ParseUUIDPipe({ version: "4" })) attachmentId: string,
		@Res() response: Response
	): Promise<void> {
		const upstream = await this.ticketingService.downloadTicketAttachment(ticketId, attachmentId)
		await this.pipeDownload(upstream, response)
	}

	@Get(":ticketId/comments/:commentId/attachments/:attachmentId")
	async downloadCommentAttachment(
		@Param("ticketId", new ParseUUIDPipe({ version: "4" })) ticketId: string,
		@Param("commentId", new ParseUUIDPipe({ version: "4" })) commentId: string,
		@Param("attachmentId", new ParseUUIDPipe({ version: "4" })) attachmentId: string,
		@Res() response: Response
	): Promise<void> {
		const upstream = await this.ticketingService.downloadCommentAttachment(
			ticketId,
			commentId,
			attachmentId
		)
		await this.pipeDownload(upstream, response)
	}

	private async pipeDownload(upstream: globalThis.Response, response: Response): Promise<void> {
		const { contentType, contentDisposition } = secureTicketingDownloadHeaders(
			upstream.headers.get("content-type"),
			upstream.headers.get("content-disposition")
		)
		const contentLength = upstream.headers.get("content-length")

		response.status(upstream.status)
		response.setHeader("Content-Type", contentType)
		response.setHeader("Cache-Control", "private, no-store")
		response.setHeader("X-Content-Type-Options", "nosniff")
		if (contentDisposition) response.setHeader("Content-Disposition", contentDisposition)
		if (contentLength) response.setHeader("Content-Length", contentLength)

		if (!upstream.body) {
			response.end()
			return
		}

		await pipeline(Readable.fromWeb(upstream.body as NodeReadableStream<Uint8Array>), response)
	}
}
