import { Module } from "@nestjs/common"

import { FilesModule } from "@/modules/v1/files/files.module"
import { DoconchainModule } from "@/services/doconchain/doconchain.module"

import { DoconchainInviteController } from "./doconchain-invite.controller"
import { DoconchainInviteService } from "./doconchain-invite.service"

@Module({
	imports: [DoconchainModule, FilesModule],
	controllers: [DoconchainInviteController],
	providers: [DoconchainInviteService],
	exports: [DoconchainInviteService],
})
export class DoconchainInviteModule {}
