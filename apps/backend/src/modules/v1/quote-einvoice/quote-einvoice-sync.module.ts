import { Module } from "@nestjs/common"

import { AppointmentsModule } from "../appointments/appointments.module"
import { SignedModule } from "../signed/signed.module"
import { WalletModule } from "../wallet/wallet.module"
import { EsnappedInvoiceSyncCron } from "./esnapped-invoice-sync.cron"
import { QuoteEinvoiceSyncService } from "./quote-einvoice-sync.service"
import { QuoteEinvoiceModule } from "./quote-einvoice.module"

/** Payment confirmation for quote e-invoices (e-Snapped status polling cron). */
@Module({
	imports: [QuoteEinvoiceModule, AppointmentsModule, SignedModule, WalletModule],
	providers: [QuoteEinvoiceSyncService, EsnappedInvoiceSyncCron],
	exports: [QuoteEinvoiceSyncService],
})
export class QuoteEinvoiceSyncModule {}
