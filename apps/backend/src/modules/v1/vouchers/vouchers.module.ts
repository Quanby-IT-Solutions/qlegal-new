import { forwardRef, Module } from "@nestjs/common"

import { RateLimitModule } from "@/common/rate-limit/rate-limit.module"

import { EventsModule } from "../events/events.module"
import { PostpaidModule } from "../postpaid/postpaid.module"
import { SubOrgTokensModule } from "../sub-org-tokens/sub-org-tokens.module"
import { TokensModule } from "../tokens/tokens.module"
import { BillerooVouchersController } from "./billeroo-vouchers.controller"
import { BillerooVouchersService } from "./billeroo-vouchers.service"
import { VouchersController } from "./vouchers.controller"
import { VouchersService } from "./vouchers.service"

@Module({
	imports: [
		EventsModule,
		RateLimitModule,
		forwardRef(() => TokensModule),
		forwardRef(() => SubOrgTokensModule),
		forwardRef(() => PostpaidModule),
	],
	controllers: [VouchersController, BillerooVouchersController],
	providers: [VouchersService, BillerooVouchersService],
	exports: [BillerooVouchersService],
})
export class VouchersModule {}
