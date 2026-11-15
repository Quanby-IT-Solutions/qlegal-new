import { Module } from "@nestjs/common"

import { PkiCrlService } from "./pki-crl.service"
import { PkiController } from "./pki.controller"

@Module({
	controllers: [PkiController],
	providers: [PkiCrlService],
})
export class PkiModule {}
