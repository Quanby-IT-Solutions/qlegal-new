import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { HomeService } from "./home.service"

@Controller()
export class HomeController {
	constructor(private readonly homeService: HomeService) {}

	@Implement(v1.home.getDemoVideo)
	@AllowAnonymous()
	async getDemoVideo() {
		return implement(v1.home.getDemoVideo).handler(async () => {
			return this.homeService.getDemoVideo()
		})
	}

	@Implement(v1.home.getLiveAnalytics)
	@AllowAnonymous()
	async getLiveAnalytics() {
		return implement(v1.home.getLiveAnalytics).handler(async () => {
			return this.homeService.getLiveAnalytics()
		})
	}
}
