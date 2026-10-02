import { Module } from "@nestjs/common"

import { EnpReviewsController } from "./enp-reviews.controller"
import { EnpReviewsService } from "./enp-reviews.service"

@Module({
	controllers: [EnpReviewsController],
	providers: [EnpReviewsService],
	exports: [EnpReviewsService],
})
export class EnpReviewsModule {}
