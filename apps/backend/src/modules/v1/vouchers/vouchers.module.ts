import { forwardRef, Module } from "@nestjs/common"

import { QuoteEinvoiceSyncModule } from "../quote-einvoice/quote-einvoice-sync.module"
import { SubOrgTokensModule } from "../sub-org-tokens/sub-org-tokens.module"
import { TokensModule } from "../tokens/tokens.module"
import { VouchersController } from "./vouchers.controller"
import { VouchersService } from "./vouchers.service"

@Module({
	imports: [
		forwardRef(() => TokensModule),
		forwardRef(() => SubOrgTokensModule),
		QuoteEinvoiceSyncModule,
	],
	controllers: [VouchersController],
	providers: [VouchersService],
	exports: [VouchersService],
})
export class VouchersModule {}
