import { Logger, type INestApplication } from "@nestjs/common"
import * as express from "express"
import type { NextFunction, Request, Response } from "express"

import { env } from "@/config/env.config"

import { parseCorsOrigins } from "./cors-origins.config"

const logger = new Logger("AppConfig")

// Routes that need a body limit above the global default. Chatbot OCR sends base64 images,
// and prepared enterprise forms send base64 PDFs. Match the raw req.path (global prefix plus
// oRPC's "/v1" contract prefix), since that is what arrives on the wire.
const OCR_EXTRACT_ROUTE = "/api/v1/admin/chatbot/ocr/extract"
const ENTERPRISE_APPLICATION_SUBMIT_ROUTE = "/api/v1/enterprise-applications"
const ENTERPRISE_PREPARED_DOCUMENT_UPLOAD_ROUTE =
	/^\/api\/v1\/enterprise-prepared-forms\/[^/]+\/documents$/

/**
 * Configure body parser middleware for non-auth routes
 * Note: bodyParser is disabled in bootstrap.ts to allow Better Auth to handle its own body parsing.
 * We need to manually add JSON parsing for all other routes.
 */
function configureBodyParser(app: INestApplication): void {
	const httpAdapter = app.getHttpAdapter()

	const buildJsonParser = (limit: string) =>
		express.json({
			// Include `application/*+json` so webhook payloads (e.g. LiveKit sends
			// `application/webhook+json`) are parsed and their raw bytes captured for
			// signature verification. Default express.json only matches `application/json`.
			type: ["application/json", "application/*+json"],
			limit,
			verify: (req: Request, _res, buf: Buffer) => {
				req.rawBody = buf
			},
		})

	// 1mb comfortably covers ordinary API payloads and keeps the DoS surface small. Base64 PDF
	// uploads need the larger 12mb limit, scoped to the specific OCR and prepared-form routes.
	const defaultJsonParser = buildJsonParser("1mb")
	const largeJsonParser = buildJsonParser("12mb")
	const enterpriseAppJsonParser = buildJsonParser("2mb")
	httpAdapter.use((req: Request, res: Response, next: NextFunction) => {
		const parser =
			req.path === OCR_EXTRACT_ROUTE
				? largeJsonParser
				: req.method === "POST" && ENTERPRISE_PREPARED_DOCUMENT_UPLOAD_ROUTE.test(req.path)
					? largeJsonParser
					: req.path === ENTERPRISE_APPLICATION_SUBMIT_ROUTE && req.method === "POST"
						? enterpriseAppJsonParser
						: defaultJsonParser
		parser(req, res, next)
	})
	httpAdapter.use(express.urlencoded({ extended: true }))
	logger.log("Body parser middleware configured")
}

/**
 * Configure CORS for the application
 */
export function configureCors(app: INestApplication): void {
	const origins = parseCorsOrigins(env.CORS_ORIGINS, env.NODE_ENV)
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
