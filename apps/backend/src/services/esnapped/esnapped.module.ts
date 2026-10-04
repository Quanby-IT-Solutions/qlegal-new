import { Module } from "@nestjs/common"

import { EsnappedService } from "./esnapped.service"

@Module({
	providers: [EsnappedService],
	exports: [EsnappedService],
})
export class EsnappedModule {}
