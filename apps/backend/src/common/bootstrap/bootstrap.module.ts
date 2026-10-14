import { Module } from "@nestjs/common"

import { env } from "@/config/env.config"

import { DevAdminBootstrapService } from "./dev-admin-bootstrap.service"

const isProd = env.NODE_ENV === "production"

/**
 * Operator bootstrap.
 * - Dev/test: controller + local convenience service.
 * - Production/staging: off. Use `pnpm operator:provision` / `pnpm operator:rotate-password`.
 */
@Module({
	imports: [],
	controllers: [],
	providers: isProd ? [] : [DevAdminBootstrapService],
})
export class BootstrapModule {}
