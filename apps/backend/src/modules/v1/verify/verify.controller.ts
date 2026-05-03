import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { VerifyService } from "./verify.service"

@Controller()
export class VerifyController {
	constructor(private readonly service: VerifyService) {}

	@Implement(v1.verify.document)
	async verifyDocument(@Req() req: any) {
		return implement(v1.verify.document).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Document Verification")
			return this.service.verifyDocument(input)
		})
	}
}
