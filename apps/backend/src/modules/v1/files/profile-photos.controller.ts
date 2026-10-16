import {
	BadRequestException,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	ParseUUIDPipe,
	Post,
	Req,
	Res,
	UploadedFile,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { FileInterceptor } from "@nestjs/platform-express"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import { randomUUID } from "node:crypto"
import * as os from "node:os"
import * as path from "node:path"
import type { Express, Request, Response } from "express"
import { diskStorage } from "multer"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { env } from "@/config/env.config"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { PROFILE_PHOTO_MAX_BYTES } from "./file-buckets"
import { FilesService } from "./files.service"

const multerOptions = {
	storage: diskStorage({
		destination: (_req, _file, cb) => {
			cb(null, os.tmpdir())
		},
		filename: (_req, file, cb) => {
			const ext = path.extname(file.originalname) || ".bin"
			cb(null, `${randomUUID()}${ext}`)
		},
	}),
	limits: { fileSize: PROFILE_PHOTO_MAX_BYTES },
}

@Controller({ path: "profile-photos", version: "1" })
export class ProfilePhotosController {
	constructor(
		private readonly filesService: FilesService,
		private readonly rateLimit: SlidingWindowRateLimitService
	) {}

	@Post()
	@UseGuards(QlegalSessionGuard)
	@UseInterceptors(SessionContextInterceptor, FileInterceptor("file", multerOptions))
	async upload(
		@UploadedFile() file: Express.Multer.File | undefined,
		@Req() req: Request
	): Promise<{ fileObjectId: string; avatarUrl: string }> {
		if (!file) {
			throw new BadRequestException("Multipart field `file` is required")
		}
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		await this.rateLimit.check(`file-upload:${q.userId}`, {
			limit: env.FILE_UPLOAD_RATE_LIMIT_MAX,
			windowMs: env.FILE_UPLOAD_RATE_LIMIT_WINDOW_MS,
			message: "File upload rate limit exceeded. Try again later.",
		})
		return this.filesService.uploadProfilePhoto({
			userId: q.userId,
			role: q.role,
			subOrgIds: q.subOrgIds,
			file,
		})
	}

	@Delete()
	@HttpCode(204)
	@UseGuards(QlegalSessionGuard)
	@UseInterceptors(SessionContextInterceptor)
	async remove(@Req() req: Request): Promise<void> {
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new BadRequestException("Missing session")
		}
		await this.filesService.removeProfilePhoto(q.userId)
	}

	@Get(":id")
	@AllowAnonymous()
	async download(
		@Param("id", new ParseUUIDPipe()) id: string,
		@Res() res: Response
	): Promise<void> {
		const { stream, contentType, contentLength } =
			await this.filesService.openProfilePhotoStream(id)
		res.setHeader("Content-Type", contentType)
		res.setHeader("Cache-Control", "public, max-age=31536000, immutable")
		res.setHeader("X-Content-Type-Options", "nosniff")
		if (contentLength > 0) {
			res.setHeader("Content-Length", String(contentLength))
		}
		stream.pipe(res)
	}
}
