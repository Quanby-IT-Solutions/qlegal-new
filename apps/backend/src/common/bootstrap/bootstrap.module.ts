import { Module } from "@nestjs/common"

import { SessionModule } from "@/common/session/session.module"
import { env } from "@/config/env.config"

import { DevAdminBootstrapService } from "./dev-admin-bootstrap.service"
import { DevAdminController } from "./dev-admin.controller"

/** Dev-only operator bootstrap. Excluded from the Nest module graph in production. */
const isProd = env.NODE_ENV === "production"

@Module({
	imports: isProd ? [] : [SessionModule],
	controllers: isProd ? [] : [DevAdminController],
	providers: isProd ? [] : [DevAdminBootstrapService],
})
export class BootstrapModule {}
