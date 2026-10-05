import { Module } from "@nestjs/common"

import { SessionModule } from "@/common/session/session.module"
import { env } from "@/config/env.config"

import { DevAdminBootstrapService } from "./dev-admin-bootstrap.service"
import { DevAdminController } from "./dev-admin.controller"
import { PlatformBootstrapService } from "./platform-bootstrap.service"

const isProd = env.NODE_ENV === "production"
const operatorBootstrapEnabled = Boolean(
	env.DEV_ADMIN_PASSWORD || env.DEV_SUPER_ADMIN_PASSWORD || env.DEV_WAREHOUSE_PASSWORD
)

/**
 * Operator bootstrap.
 * - Dev/test: controller + service.
 * - Production (including staging): service only, and only when a DEV_* password is set.
 *   Leave those unset in true production.
 */
@Module({
	imports: isProd ? [] : [SessionModule],
	controllers: isProd ? [] : [DevAdminController],
	providers: [
		PlatformBootstrapService,
		...(!isProd || operatorBootstrapEnabled ? [DevAdminBootstrapService] : []),
	],
})
export class BootstrapModule {}
