import { Module } from "@nestjs/common"

import { PaymongoModule } from "@/services/paymongo/paymongo.module"
import { PaymongoChildAccountsModule } from "@/modules/v1/paymongo-child-accounts/paymongo-child-accounts.module"

import { QuotePaymongoService } from "./quote-paymongo.service"

@Module({
	imports: [PaymongoModule, PaymongoChildAccountsModule],
	providers: [QuotePaymongoService],
	exports: [QuotePaymongoService],
})
export class QuotePaymongoModule {}
