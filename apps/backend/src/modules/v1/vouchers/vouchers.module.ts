import { Module, forwardRef } from "@nestjs/common"

import { TokensModule } from "../tokens/tokens.module"
import { VouchersController } from "./vouchers.controller"
import { VouchersService } from "./vouchers.service"

@Module({
	imports: [forwardRef(() => TokensModule)],
	controllers: [VouchersController],
	providers: [VouchersService],
	exports: [VouchersService],
})
export class VouchersModule {}
