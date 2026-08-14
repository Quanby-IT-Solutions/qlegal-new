import type { CallHandler, ExecutionContext } from "@nestjs/common"
import { GUARDS_METADATA } from "@nestjs/common/constants"
import { randomUUID } from "node:crypto"
import { access, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import express from "express"
import multer from "multer"
import { lastValueFrom, throwError } from "rxjs"
import request from "supertest"

import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import {
	sanitizeUpstreamContentDisposition,
	secureTicketingDownloadHeaders,
	TicketingFilesController,
	TicketingUploadCleanupInterceptor,
	ticketingUploadOptions,
} from "./ticketing-files.controller"
import { TicketingController } from "./ticketing.controller"

jest.mock("./ticketing.service", () => ({ TicketingService: class TicketingService {} }))
jest.mock("@/config/api-versions.config", () => ({
	v1: {
		ticketing: {
			listTickets: {},
			getTicket: {},
			createTicket: {},
			updateTicket: {},
			deleteTicket: {},
			listComments: {},
			createComment: {},
			updateComment: {},
			deleteComment: {},
			listTicketAttachments: {},
			listCommentAttachments: {},
		},
	},
}))

jest.mock("@orpc/nest", () => ({ Implement: () => () => undefined }))
jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
}))

describe("Ticketing controller authentication", () => {
	it.each([TicketingController, TicketingFilesController])(
		"requires an authenticated session for %p",
		controller => {
			expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toEqual([QlegalSessionGuard])
		}
	)
})

describe("Ticketing upload proxy", () => {
	it("does not impose a QLegal file-size limit", () => {
		expect(ticketingUploadOptions.limits).toEqual({ fields: 0, files: 1, parts: 2 })
		expect(ticketingUploadOptions.limits).not.toHaveProperty("fileSize")
	})

	it("accepts the intended single-file multipart request", async () => {
		const app = express()
		const upload = multer(ticketingUploadOptions)

		app.post("/upload", upload.single("file"), async (incoming, response, next) => {
			try {
				if (!incoming.file) {
					response.status(400).end()
					return
				}
				await unlink(incoming.file.path)
				response.status(204).end()
			} catch (error) {
				next(error)
			}
		})

		await request(app)
			.post("/upload")
			.attach("file", Buffer.from("attachment"), "evidence.txt")
			.expect(204)
	})

	it("removes a temporary upload when a downstream pipe or handler fails", async () => {
		const temporaryPath = join(tmpdir(), `${randomUUID()}.upload`)
		await writeFile(temporaryPath, "attachment")
		const request = { file: { path: temporaryPath } }
		const context = {
			switchToHttp: () => ({ getRequest: () => request }),
		} as unknown as ExecutionContext
		const next = {
			handle: () => throwError(() => new Error("invalid ticket id")),
		} as CallHandler

		await expect(
			lastValueFrom(new TicketingUploadCleanupInterceptor().intercept(context, next))
		).rejects.toThrow("invalid ticket id")
		await expect(access(temporaryPath)).rejects.toMatchObject({ code: "ENOENT" })
	})
})

describe("sanitizeUpstreamContentDisposition", () => {
	it("keeps a safe Ticketing filename", () => {
		expect(sanitizeUpstreamContentDisposition('inline; filename="evidence.pdf"')).toBe(
			'inline; filename="evidence.pdf"'
		)
	})

	it.each([
		'inline; filename="safe.pdf"\r\nX-Injected: true',
		'form-data; name="file"',
		`attachment; filename="${"x".repeat(1100)}"`,
	])("rejects an unsafe value", value => {
		expect(sanitizeUpstreamContentDisposition(value)).toBeNull()
	})
})

describe("secureTicketingDownloadHeaders", () => {
	it("keeps safe static content inline", () => {
		expect(
			secureTicketingDownloadHeaders("application/pdf", 'inline; filename="evidence.pdf"')
		).toEqual({
			contentType: "application/pdf",
			contentDisposition: 'inline; filename="evidence.pdf"',
		})
	})

	it.each(["video/mp4", "video/ogg", "video/quicktime", "video/webm"])(
		"keeps browser-safe video content type %s inline",
		contentType => {
			expect(
				secureTicketingDownloadHeaders(contentType, 'inline; filename="recording.mp4"')
			).toEqual({
				contentType,
				contentDisposition: 'inline; filename="recording.mp4"',
			})
		}
	)

	it.each(["text/html", "image/svg+xml", "application/javascript", null])(
		"forces active or unknown content type %p to download",
		contentType => {
			expect(secureTicketingDownloadHeaders(contentType, 'inline; filename="payload.txt"')).toEqual(
				{
					contentType: "application/octet-stream",
					contentDisposition: 'attachment; filename="payload.txt"',
				}
			)
		}
	)
})
