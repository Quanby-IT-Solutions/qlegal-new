import { Logger, type INestApplication } from "@nestjs/common"
import * as express from "express"
import type { Request } from "express"

import { env } from "@/config/env.config"

const logger = new Logger("AppConfig")

/**
 * Configure body parser middleware for non-auth routes
 * Note: bodyParser is disabled in bootstrap.ts to allow Better Auth to handle its own body parsing.
 * We need to manually add JSON parsing for all other routes.
 */
function configureBodyParser(app: INestApplication): void {
	const httpAdapter = app.getHttpAdapter()
	httpAdapter.use(
		express.json({
			// Include `application/*+json` so webhook payloads (e.g. LiveKit sends
			// `application/webhook+json`) are parsed and their raw bytes captured for
			// signature verification. Default express.json only matches `application/json`.
			type: ["application/json", "application/*+json"],
			// Default express.json limit is 100kb, which rejects any real base64-encoded
			// image (e.g. chatbot OCR uploads, up to ~8,000,000 chars per the contract)
			// with a raw PayloadTooLargeError before Zod/the handler ever runs.
			limit: "12mb",
			verify: (req: Request, _res, buf: Buffer) => {
				req.rawBody = buf
			},
		})
	)
	httpAdapter.use(express.urlencoded({ extended: true }))
	logger.log("Body parser middleware configured")
}

/**
 * Configure CORS for the application
 */
export function configureCors(app: INestApplication): void {
	const origins = env.CORS_ORIGINS.split(",").map(origin => origin.trim())
	app.enableCors({
		origin: origins,
		credentials: true,
		exposedHeaders: [
			"X-Qlegal-Document-Password",
			"Accept-Ranges",
			"Content-Range",
			"Content-Length",
			"Content-Type",
		],
	})
	logger.log(`CORS enabled for origins: ${origins.join(", ")}`)
}

/**
 * Enable graceful shutdown handlers for SIGTERM and SIGINT signals
 */
function enableGracefulShutdown(app: INestApplication): void {
	const shutdown = async (signal: string): Promise<void> => {
		logger.log(`Received ${signal}, starting graceful shutdown...`)
		try {
			await app.close()
			logger.log("Application closed successfully")
			process.exit(0)
		} catch (error) {
			logger.error("Error during graceful shutdown", error)
			process.exit(1)
		}
	}

	process.on("SIGTERM", () => void shutdown("SIGTERM"))
	process.on("SIGINT", () => void shutdown("SIGINT"))
	logger.log("Graceful shutdown handlers registered")
}

/**
 * Configure all application-level settings
 * Note: Global pipes/interceptors/filters are registered via APP_* providers in app.module.ts
 */
export function configureApp(app: INestApplication): void {
	configureCors(app)
	configureBodyParser(app)
	enableGracefulShutdown(app)
}

interface ConfigureAppOptions {
	skipCors?: boolean
}

export function configureAppWithOptions(
	app: INestApplication,
	options: ConfigureAppOptions = {}
): void {
	if (!options.skipCors) {
		configureCors(app)
	}
	configureBodyParser(app)
	enableGracefulShutdown(app)
}
