import { Module } from "@nestjs/common"

import { PaymongoModule } from "@/services/paymongo/paymongo.module"

import { QuotePaymongoService } from "./quote-paymongo.service"

@Module({
	imports: [PaymongoModule],
	providers: [QuotePaymongoService],
	exports: [QuotePaymongoService],
})
export class QuotePaymongoModule {}
