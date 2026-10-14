import { Module } from "@nestjs/common"

import { SessionModule } from "@/common/session/session.module"
import { env } from "@/config/env.config"

import { DevAdminBootstrapService } from "./dev-admin-bootstrap.service"
import { DevAdminController } from "./dev-admin.controller"

const isProd = env.NODE_ENV === "production"

/**
 * Operator bootstrap.
 * - Dev/test: controller + local convenience service.
 * - Production/staging: off. Use `pnpm operator:provision` / `pnpm operator:rotate-password`.
 */
@Module({
	imports: isProd ? [] : [SessionModule],
	controllers: isProd ? [] : [DevAdminController],
	providers: isProd ? [] : [DevAdminBootstrapService],
})
export class BootstrapModule {}
