import { Injectable, Logger } from "@nestjs/common"

import type { EmailAdapter, TransactionalEmailTemplate } from "./email-adapter"

@Injectable()
export class ConsoleEmailAdapter implements EmailAdapter {
	private readonly log = new Logger(ConsoleEmailAdapter.name)

	async sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>
	) {
		this.log.log(`[email:${template}] to=${to} ${JSON.stringify(vars)}`)
	}
}
