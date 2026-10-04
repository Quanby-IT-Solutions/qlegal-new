import { Module } from "@nestjs/common"

import { BillerooModule } from "@/services/billeroo/billeroo.module"
import { EsnappedModule } from "@/services/esnapped/esnapped.module"

import { EsnappedAccountsModule } from "../esnapped-accounts/esnapped-accounts.module"
import { QuoteEinvoiceService } from "./quote-einvoice.service"

/**
 * e-Snapped quote e-invoices (issue / supersede / poll). Has no dependency on the domain
 * modules so appointments, document reviews, and registry can import it without cycles.
 */
@Module({
	imports: [EsnappedModule, BillerooModule, EsnappedAccountsModule],
	providers: [QuoteEinvoiceService],
	exports: [QuoteEinvoiceService],
})
export class QuoteEinvoiceModule {}
