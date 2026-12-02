import { Module } from "@nestjs/common"

import { PkiCrlService } from "./pki-crl.service"
import { PkiController } from "./pki.controller"

@Module({
	controllers: [PkiController],
	providers: [PkiCrlService],
	// Exported so the seal's long-term-validation step embeds the SAME cached
	// CRL this endpoint serves, instead of building and caching a second one.
	exports: [PkiCrlService],
})
export class PkiModule {}
