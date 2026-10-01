import { forwardRef, Module } from "@nestjs/common"

import { SubOrgTokensModule } from "../sub-org-tokens/sub-org-tokens.module"
import { TokensModule } from "../tokens/tokens.module"
import { VouchersController } from "./vouchers.controller"
import { VouchersService } from "./vouchers.service"

@Module({
	imports: [forwardRef(() => TokensModule), forwardRef(() => SubOrgTokensModule)],
	controllers: [VouchersController],
	providers: [VouchersService],
	exports: [VouchersService],
})
export class VouchersModule {}
