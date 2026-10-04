import { Module } from "@nestjs/common"

import { BillerooService } from "./billeroo.service"

@Module({
	providers: [BillerooService],
	exports: [BillerooService],
})
export class BillerooModule {}
