import { Module } from "@nestjs/common"

import { PaymongoChildAccountsController } from "./paymongo-child-accounts.controller"
import { PaymongoChildAccountsService } from "./paymongo-child-accounts.service"

@Module({
	controllers: [PaymongoChildAccountsController],
	providers: [PaymongoChildAccountsService],
	exports: [PaymongoChildAccountsService],
})
export class PaymongoChildAccountsModule {}
