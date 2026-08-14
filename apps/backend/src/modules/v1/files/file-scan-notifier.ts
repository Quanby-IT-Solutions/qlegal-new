import { Logger } from "@nestjs/common"

import { createEmailAdapter } from "@/services/email/email-adapter.provider"

export class FileScanNotifier {
	private readonly log = new Logger(FileScanNotifier.name)
	private readonly email = createEmailAdapter()

	async infected(args: { email: string; fileId: string; signature: string }): Promise<void> {
		try {
			await this.email.sendSecurityAlert(args.email, {
				subject: "Action required: uploaded file blocked by security scan",
				text: `Your uploaded file (${args.fileId}) was blocked because the malware scan detected ${args.signature}. Do not attempt to upload it again. Contact support if you believe this is an error.`,
			})
		} catch (error) {
			this.log.error(`Could not notify file owner ${args.fileId}`, error as Error)
		}
	}

	async exhausted(args: { operatorEmail?: string; fileId: string; reason: string }): Promise<void> {
		const message = `File scan failed after all retries. file_id=${args.fileId} reason=${args.reason}`
		this.log.error(
			JSON.stringify({ event: "file_scan_exhausted", fileId: args.fileId, reason: args.reason })
		)
		if (!args.operatorEmail) return
		try {
			await this.email.sendSecurityAlert(args.operatorEmail, {
				subject: "QLegal alert: file scan retries exhausted",
				text: message,
			})
		} catch (error) {
			this.log.error(`Could not send file-scan operator alert for ${args.fileId}`, error as Error)
		}
	}
}
