import { Logger, type INestApplication } from "@nestjs/common"
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from "http"
import { toNodeHandler } from "better-auth/node"

import {
	AUTH_BASE_PATH,
	authEnv,
	getAuthForOrigin,
	normalizeTrustedOrigins,
	resolveRequestAuthOrigin,
	setCurrentAuthPlatformContext,
	type HeadersLike,
} from "@repo/auth"

import { getVersionKeys } from "@/config/api-versions.config"
import { generateBetterAuthSchema } from "@/utils/openapi"

const logger = new Logger("BetterAuthConfig")

interface JsonResponse {
	json: (body: Record<string, unknown>) => void
}

function summarizeSetCookie(cookie: string): string {
	const [nameValue, ...attributes] = cookie.split(";")
	const name = nameValue?.split("=", 1)[0]?.trim() || "unknown"
	return `${name}{${attributes
		.map(attribute => attribute.trim())
		.filter(Boolean)
		.join(";")}}`
}

export function resolveBetterAuthOriginForHeaders(
	headers: IncomingHttpHeaders,
	env: {
		BETTER_AUTH_URL?: string
		BETTER_AUTH_TRUSTED_ORIGINS: string
	} = authEnv
): string | undefined {
	return resolveRequestAuthOrigin({
		headers: headers as HeadersLike,
		configuredBaseUrl: env.BETTER_AUTH_URL,
		trustedOrigins: normalizeTrustedOrigins(env.BETTER_AUTH_TRUSTED_ORIGINS),
		nodeEnv: process.env.NODE_ENV,
	})
}

/**
 * Creates middleware that routes versioned auth paths to Better Auth
 *
 * Rewrites URLs like /api/v1/auth/ok -> /auth/ok before passing to Better Auth handler.
 * This allows the same Better Auth instance to handle all API versions.
 */
function createAuthMiddleware(versionedAuthPaths: string[]) {
	return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
		const url = req.url ?? ""
		const matchedPath = versionedAuthPaths.find(path => url.startsWith(path))

		if (matchedPath) {
			const authOrigin = resolveBetterAuthOriginForHeaders(req.headers)
			setCurrentAuthPlatformContext(req.headers)
			const handler = toNodeHandler(getAuthForOrigin(authOrigin))
			const originalSetHeader = res.setHeader.bind(res)
			res.once("finish", () => {
				if (!/\/callback\/|\/sign-in\//.test(url)) return
				const value = res.getHeader("set-cookie")
				const cookies = Array.isArray(value) ? value : value ? [String(value)] : []
				const cookieSummaries = cookies.map(summarizeSetCookie)
				logger.warn(
					`Auth Final Set-Cookie path=${url.split("?", 1)[0]} cookies=${cookieSummaries.join(",")}`
				)
			})
			res.setHeader = ((name: string, value: number | string | readonly string[]) => {
				if (name.toLowerCase() === "set-cookie" && /\/callback\/|\/sign-in\//.test(url)) {
					const cookies = Array.isArray(value) ? value : [String(value)]
					const cookieNames = cookies.map(cookie => cookie.split("=", 1)[0]).filter(Boolean)
					logger.warn(`Auth Set-Cookie path=${url.split("?", 1)[0]} names=${cookieNames.join(",")}`)
				}
				return originalSetHeader(name, value)
			}) as ServerResponse["setHeader"]
			req.url = url.replace(matchedPath, AUTH_BASE_PATH)
			return handler(req, res)
		}

		next()
	}
}

/**
 * Registers OpenAPI documentation endpoint for auth routes
 */
function registerAuthOpenApiEndpoint(httpServer: any, authPath: string): void {
	httpServer.get(`${authPath}/open-api`, async (_: unknown, res: JsonResponse) => {
		res.json(await generateBetterAuthSchema())
	})
}

/**
 * Set up Better Auth routes for all registered API versions
 *
 * Routes are registered at /api/v1/auth/*, /api/v2/auth/*, etc.
 * All versions share the same Better Auth instance with URL rewriting.
 */
export function setupBetterAuth(app: INestApplication): void {
	const httpServer = app.getHttpAdapter().getInstance()
	const versions = getVersionKeys()
	const authPaths = versions.map(version => `/api/${version}/auth`)

	// Single middleware handles all versioned auth routes
	httpServer.use(createAuthMiddleware(authPaths))

	// Register OpenAPI endpoints for each version
	for (const authPath of authPaths) {
		registerAuthOpenApiEndpoint(httpServer, authPath)
		logger.log(`Auth routes registered at ${authPath}/*`)
	}
}
