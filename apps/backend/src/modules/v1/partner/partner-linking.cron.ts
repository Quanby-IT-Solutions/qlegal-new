import { Injectable } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"

import { PartnerLinkingService } from "./partner-linking.service"

@Injectable()
export class PartnerLinkingCron {
	constructor(private readonly service: PartnerLinkingService) {}
	@Cron("0 * * * * *")
	async cleanup() {
		await this.service.cleanup()
	}
}
