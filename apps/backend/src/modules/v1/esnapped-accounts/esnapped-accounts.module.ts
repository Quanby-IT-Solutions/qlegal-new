import { Module } from "@nestjs/common"

import { EsnappedModule } from "@/services/esnapped/esnapped.module"

import { EsnappedAccountsController } from "./esnapped-accounts.controller"
import { EsnappedAccountsService } from "./esnapped-accounts.service"

@Module({
	imports: [EsnappedModule],
	controllers: [EsnappedAccountsController],
	providers: [EsnappedAccountsService],
	exports: [EsnappedAccountsService],
})
export class EsnappedAccountsModule {}
