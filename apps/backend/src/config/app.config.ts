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
 * Mobile resumable upload chunks (`PATCH /api/v1/files/uploads/:id`) arrive as raw bytes, not
 * JSON. The raw parser is scoped to exactly this method and path; every other route keeps
 * the JSON parser. 16mb matches `RESUMABLE_CHUNK_MAX_BYTES`.
 */
const RESUMABLE_CHUNK_ROUTE = /^\/api\/v1\/files\/uploads\/[^/]+$/

export function isResumableChunkRequest(req: { method: string; path: string }): boolean {
	return req.method === "PATCH" && RESUMABLE_CHUNK_ROUTE.test(req.path)
}

/**
 * Response headers browsers may read. `set-auth-token` is deliberately not listed:
 * it is the Better Auth bearer token, and only the native mobile app should see it.
 * The auth plugin already withholds the header unless the request sends
 * `X-Qlegal-Client: mobile`. Omitting it here is the second half of that protection:
 * even if a cross-origin page spoofs that header and the token is emitted, the
 * browser will not let the page's JavaScript read it. Native HTTP clients are not
 * bound by CORS expose lists, so the Flutter app can still read the header.
 *
 * Request headers are not listed on purpose: the CORS middleware then reflects
 * what a preflight asks for, which is what lets the mobile app's
 * `X-Qlegal-Platform-Id`, `X-Qlegal-Client`, and `Upload-Offset` through.
 */
export const CORS_EXPOSED_HEADERS = [
	"X-Qlegal-Document-Password",
	"Accept-Ranges",
	"Content-Range",
	"Content-Length",
	"Content-Type",
]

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
	const resumableChunkParser = express.raw({ type: () => true, limit: "16mb" })
	httpAdapter.use((req: Request, res: Response, next: NextFunction) => {
		if (isResumableChunkRequest(req)) {
			resumableChunkParser(req, res, next)
			return
		}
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
		exposedHeaders: CORS_EXPOSED_HEADERS,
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
