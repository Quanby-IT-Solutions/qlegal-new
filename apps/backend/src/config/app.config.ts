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
 * The auth plugin withholds the header unless the request sends
 * `X-Qlegal-Client: mobile` *and* has no `Origin` and no `Sec-Fetch-*`, and it also strips
 * `set-auth-token` from `Access-Control-Expose-Headers` on every path. Omitting
 * it here is defense in depth: even if a response were to include the token,
 * cross-origin JavaScript could not read it. Native HTTP clients are not bound
 * by CORS expose lists.
 *
 * Request headers are not listed as a static allow-list so the CORS middleware
 * can reflect a preflight's `Access-Control-Request-Headers` (platform id,
 * `Upload-Offset`, `Idempotency-Key`, …). `x-qlegal-client` is then removed
 * from that reflected list ({@link withoutCorsAllowedMobileClientHeader}): the
 * web app does not send it, and allowing it would let a page on an allowed
 * origin spoof the mobile client on the preflight.
 */
export const CORS_EXPOSED_HEADERS = [
	"X-Qlegal-Document-Password",
	"Accept-Ranges",
	"Content-Range",
	"Content-Length",
	"Content-Type",
]

const MOBILE_CLIENT_CORS_HEADER = "x-qlegal-client"

/**
 * Drop `x-qlegal-client` from a preflight Access-Control-Request-Headers list,
 * keeping every other requested header.
 */
export function withoutCorsAllowedMobileClientHeader(
	requested: string | string[] | undefined
): string | undefined {
	if (!requested) return undefined
	const raw = Array.isArray(requested) ? requested.join(",") : requested
	const kept = raw
		.split(",")
		.map(header => header.trim())
		.filter(header => header && header.toLowerCase() !== MOBILE_CLIENT_CORS_HEADER)
	return kept.length ? kept.join(", ") : undefined
}

/** Runs before `enableCors` so the reflect-headers path never allows the mobile client header. */
export function stripMobileClientCorsPreflight(
	req: { method?: string; headers: Record<string, unknown> },
	_res: unknown,
	next: () => void
): void {
	const raw = req.headers["access-control-request-headers"]
	if (typeof raw === "string") {
		const filtered = withoutCorsAllowedMobileClientHeader(raw)
		if (filtered) req.headers["access-control-request-headers"] = filtered
		else delete req.headers["access-control-request-headers"]
	}
	next()
}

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
	app.getHttpAdapter().use(stripMobileClientCorsPreflight)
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
