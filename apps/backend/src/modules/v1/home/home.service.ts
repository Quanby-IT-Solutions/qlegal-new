import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { type V1Outputs } from "@/config/contract-types"
import { env } from "@/config/env.config"
import { hasS3Credentials } from "@/modules/v1/files/file-storage.adapter"

type HomeDemoVideoDto = V1Outputs["home"]["getDemoVideo"]

@Injectable()
export class HomeService {
	private readonly log = new Logger(HomeService.name)

	/**
	 * Returns the backend stream URL for the landing-page demo MP4.
	 * The stream handler reads the private S3 object with server credentials.
	 */
	async getDemoVideo(): Promise<HomeDemoVideoDto> {
		if (!hasS3Credentials(env) || !env.S3_BUCKET_NAME?.trim()) {
			throw new ORPCError("NOT_FOUND", {
				message: "Home demo video is not available (S3 is not configured)",
			})
		}

		try {
			const base = (env.INTERNAL_API_BASE_URL?.trim() || `http://127.0.0.1:${env.PORT}/api`).replace(
				/\/$/,
				""
			)
			return {
				url: `${base}/v1/home/demo-video/stream`,
				expiresInSeconds: 60 * 60,
			}
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			this.log.warn(`Failed to resolve home demo video URL: ${message}`)
			throw new ServiceUnavailableException("Could not resolve home demo video")
		}
	}
}
