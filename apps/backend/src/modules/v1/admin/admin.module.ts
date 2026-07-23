import { Module } from "@nestjs/common"

import { FirmCreditsModule } from "../firm-credits/firm-credits.module"
import { PaymentsModule } from "../payments/payments.module"
import { WalletModule } from "../wallet/wallet.module"
import { AdminController } from "./admin.controller"
import { AdminService } from "./admin.service"

@Module({
	imports: [PaymentsModule, WalletModule, FirmCreditsModule],
	controllers: [AdminController],
	providers: [AdminService],
})
export class AdminModule {}
