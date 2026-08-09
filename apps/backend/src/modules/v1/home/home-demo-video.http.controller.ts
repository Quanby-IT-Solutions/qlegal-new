import {
	Controller,
	Get,
	Header,
	NotFoundException,
	Req,
	Res,
	ServiceUnavailableException,
} from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"
import { finished } from "node:stream/promises"

import { env } from "@/config/env.config"
import {
	hasS3Credentials,
	openPhysicalObjectReadStream,
} from "@/modules/v1/files/file-storage.adapter"

/**
 * Public HTTP stream for the landing-page demo MP4.
 * Uses server S3 credentials so the object can stay private (no public bucket ACL).
 */
@Controller({ path: "home", version: "1" })
@AllowAnonymous()
export class HomeDemoVideoHttpController {
	@Get("demo-video/stream")
	@Header("Accept-Ranges", "bytes")
	@Header("Cache-Control", "private, max-age=300")
	async stream(@Req() req: Request, @Res() res: Response): Promise<void> {
		if (!hasS3Credentials(env) || !env.S3_BUCKET_NAME?.trim()) {
			throw new NotFoundException("Home demo video is not available (S3 is not configured)")
		}

		const rangeHeader = typeof req.headers.range === "string" ? req.headers.range : undefined

		try {
			const opened = await openPhysicalObjectReadStream({
				env,
				key: env.HOME_DEMO_VIDEO_S3_KEY,
				rangeHeader,
			})

			res.status(opened.statusCode)
			res.setHeader("Content-Type", opened.contentType || "video/mp4")
			res.setHeader("Accept-Ranges", "bytes")
			if (opened.contentLength > 0) {
				res.setHeader("Content-Length", String(opened.contentLength))
			}
			if (opened.contentRange) {
				res.setHeader("Content-Range", opened.contentRange)
			}

			opened.stream.pipe(res)
			await finished(opened.stream)
		} catch (err) {
			if (res.headersSent) {
				res.destroy(err instanceof Error ? err : undefined)
				return
			}
			if (err instanceof NotFoundException) throw err
			const message = err instanceof Error ? err.message : String(err)
			// Log key (not credentials) so misconfigured HOME_DEMO_VIDEO_S3_KEY is obvious in logs.
			console.warn(
				`[home-demo-video] stream failed key=${JSON.stringify(env.HOME_DEMO_VIDEO_S3_KEY)}: ${message}`
			)
			throw new ServiceUnavailableException("Could not stream home demo video from object storage")
		}
	}
}
