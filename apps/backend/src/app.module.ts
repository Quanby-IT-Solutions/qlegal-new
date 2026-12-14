import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core"
import { ScheduleModule } from "@nestjs/schedule"
import { SentryGlobalFilter, SentryModule } from "@sentry/nestjs/setup"
import { AuthModule } from "@thallesp/nestjs-better-auth"
import { ZodSerializerInterceptor, ZodValidationPipe } from "nestjs-zod"

import { getAuth } from "@repo/auth"

import { AnalyticsModule } from "@/common/analytics/analytics.module"
import { BootstrapModule } from "@/common/bootstrap/bootstrap.module"
import { DistributedLockModule } from "@/common/distributed-lock/distributed-lock.module"
import { EnbBackupModule } from "@/common/enb-backup/enb-backup.module"
import { HttpExceptionFilter } from "@/common/filters/http-exception.filter"
import { MulterExceptionFilter } from "@/common/filters/multer-exception.filter"
import { HttpMetricsInterceptor } from "@/common/metrics/http-metrics.interceptor"
import { MetricsModule } from "@/common/metrics/metrics.module"
import { RateLimitModule } from "@/common/rate-limit/rate-limit.module"
import { RedisModule } from "@/common/redis/redis.module"
import { V1Module } from "@/modules/v1/v1.module"

import { ORPCCommonModule } from "./common/orpc/orpc.module"
import { SessionModule } from "./common/session/session.module"
import { SigningModule } from "./common/signing/signing.module"
import { env } from "./config/env.config"
import { DoconchainModule } from "./services/doconchain/doconchain.module"
import { DocusignModule } from "./services/docusign/docusign.module"
import { LmsModule } from "./services/lms/lms.module"
import { ScRegistryModule } from "./services/sc-registry/sc-registry.module"
import { EmailVerifiedGuard } from "./shared/guards/email-verified.guard"
import { MaintenanceGuard } from "./shared/guards/maintenance.guard"
import { PlatformEntryGuard } from "./shared/guards/platform-entry.guard"
import { RoleGuard } from "./shared/guards/role.guard"
import { TenancyGuard } from "./shared/guards/tenancy.guard"
import { AuditInterceptor } from "./shared/interceptors/audit.interceptor"

@Module({
	imports: [
		// Sentry first so its interceptor wraps everything else (init itself runs in src/instrument.ts).
		SentryModule.forRoot(),
		ScheduleModule.forRoot(),
		RedisModule,
		DistributedLockModule,
		RateLimitModule,
		// Core configuration
		ConfigModule.forRoot({
			isGlobal: true,
			envFilePath: ".env",
			load: [() => env],
		}),
		// Authentication (controllers disabled - we register versioned routes in setupBetterAuth)
		AuthModule.forRoot({ auth: getAuth(), disableControllers: true }),
		BootstrapModule,
		EnbBackupModule,
		MetricsModule,
		AnalyticsModule,
		SessionModule,
		DoconchainModule,
		DocusignModule,
		SigningModule,
		LmsModule,
		ScRegistryModule,
		// oRPC setup
		ORPCCommonModule,
		// Versioned modules
		V1Module,
	],
	providers: [
		TenancyGuard,
		RoleGuard,
		// Global providers
		{
			provide: APP_GUARD,
			useClass: MaintenanceGuard,
		},
		{
			provide: APP_GUARD,
			useClass: EmailVerifiedGuard,
		},
		{
			// Runs after EmailVerifiedGuard: T&C / DPA acceptance is the last
			// platform-entry prerequisite before any protected route.
			provide: APP_GUARD,
			useClass: PlatformEntryGuard,
		},
		{
			provide: APP_PIPE,
			useClass: ZodValidationPipe,
		},
		{
			provide: APP_INTERCEPTOR,
			useClass: ZodSerializerInterceptor,
		},
		{
			provide: APP_INTERCEPTOR,
			useClass: AuditInterceptor,
		},
		{
			provide: APP_INTERCEPTOR,
			useClass: HttpMetricsInterceptor,
		},
		{
			// Ordering is load-bearing: Nest matches filters last-registered-first, so Sentry's
			// catch-all must be FIRST here. It only handles exceptions no later filter claims
			// (non-HttpException throws — previously Nest's anonymous 500s), captures them, and
			// delegates the response to Nest's base handler. HttpExceptionFilter below keeps
			// owning the HTTP error response shape.
			provide: APP_FILTER,
			useClass: SentryGlobalFilter,
		},
		{
			provide: APP_FILTER,
			useClass: HttpExceptionFilter,
		},
		{
			provide: APP_FILTER,
			useClass: MulterExceptionFilter,
		},
	],
})
export class AppModule {}
