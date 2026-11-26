import { Injectable, Logger } from "@nestjs/common"

import {
	isAiCompressionPurpose,
	runAiCompressionAgent,
	safeUnlink,
	type AiCompressionResult,
} from "./ai-compression-agent"

function isCompressionAgentEnabled(): boolean {
	const raw = process.env.AI_COMPRESSION_AGENT_ENABLED
	if (raw === undefined || raw.trim() === "") return true
	return raw === "true"
}

@Injectable()
export class AiCompressionAgentService {
	private readonly logger = new Logger(AiCompressionAgentService.name)

	isEnabled(): boolean {
		return isCompressionAgentEnabled()
	}

	shouldRun(purpose: string): boolean {
		return this.isEnabled() && isAiCompressionPurpose(purpose)
	}

	async optimizeUpload(args: {
		filePath: string
		mime: string
		originalName: string
		originalSizeBytes: number
		purpose: string
	}): Promise<AiCompressionResult | null> {
		if (!this.shouldRun(args.purpose)) {
			return null
		}

		const result = await runAiCompressionAgent({
			filePath: args.filePath,
			mime: args.mime,
			originalName: args.originalName,
			originalSizeBytes: args.originalSizeBytes,
			purpose: args.purpose,
		})

		if (result.status === "applied") {
			this.logger.log(
				`AI Compression Agent applied for ${args.purpose}: ${result.originalBytes} → ${result.finalBytes} bytes (saved ${result.savedBytes})`
			)
		} else if (result.status === "failed") {
			this.logger.warn(
				`AI Compression Agent failed for ${args.purpose}: ${result.reason ?? "unknown"}`
			)
		}

		return result
	}

	async cleanupOutput(path: string | undefined): Promise<void> {
		await safeUnlink(path)
	}
}
