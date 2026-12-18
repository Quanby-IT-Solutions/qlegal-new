import "dotenv/config"

import type { NextConfig } from "next"
import path from "node:path"
import { withSentryConfig } from "@sentry/nextjs/config"

import "./env"

import { portalRedirectRules } from "./features/navigation/lib/portal-route-redirects"

/** Nest origin for dev API proxy (server-side only; default Nest listen address). */
const DEV_BACKEND_ORIGIN = process.env.BACKEND_PROXY_ORIGIN ?? "http://127.0.0.1:3080"

/**
 * Customer sign-in/sign-up entry pages sent to `AUTH_REDIRECT_ORIGIN` when it is set, so one
 * deployment (e.g. quanbylegal.com) hands authentication to the other (notario.ph).
 * Mid-flow routes (`/mfa`, `/oauth/*`, `/verify-email`) and staff sign-ins stay local: they
 * depend on cookies set on this origin.
 */
const AUTH_REDIRECT_SOURCES = [
	"/login",
	"/register",
	"/register/:path*",
	"/forgot-password",
	"/reset-password",
] as const

function authRedirects() {
	const origin = process.env.AUTH_REDIRECT_ORIGIN?.trim().replace(/\/$/, "")
	if (!origin) return []
	// Temporary (307) so browsers do not cache it; the query string is carried over by Next.
	return AUTH_REDIRECT_SOURCES.map(source => ({
		source,
		destination: `${origin}${source}`,
		permanent: false,
	}))
}

const contentSecurityPolicyReportOnly = [
	"default-src 'self'",
	"base-uri 'self'",
	"form-action 'self'",
	"frame-ancestors 'none'",
	"object-src 'none'",
	"script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://www.googletagmanager.com https://www.google-analytics.com https://*.hyperverge.co https://browser.sentry-cdn.com",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob: https:",
	"font-src 'self' data:",
	"connect-src 'self' https: wss: ws:",
	"media-src 'self' blob: https:",
	"frame-src 'self' https:",
	// Same-origin workers, including the pdf.js 5.4.296 file at
	// `/pdf.worker-5.4.296.min.mjs` used by @repo/signing-ui. The app's pdf.js 6.x
	// worker stays at `/pdf.worker.min.mjs`.
	"worker-src 'self' blob:",
	"manifest-src 'self'",
	// upgrade-insecure-requests is ignored (and console-errors) in Report-Only CSP.
].join("; ")

const securityHeaders = [
	{ key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicyReportOnly },
	{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
	{ key: "X-Frame-Options", value: "DENY" },
	{ key: "X-Content-Type-Options", value: "nosniff" },
	{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
	{
		key: "Permissions-Policy",
		value:
			"camera=(self), microphone=(self), display-capture=(self), geolocation=(self), fullscreen=(self)",
	},
]

/** Monorepo root (pnpm-lock.yaml / workspace packages). Required so Turbopack does not
 *  mis-infer `apps/web/app` as the project directory. */
const monorepoRoot = path.resolve(import.meta.dirname, "../..")

/**
 * Next build worker count. Defaults to 1 (the low-memory setting from acf0ec9c6, after
 * `next build --webpack` was OOM-killed at ~12.8 GB RSS). Hosts with more RAM (the
 * 32 GB staging box) opt in with NEXT_BUILD_CPUS=2 or 3; production sets nothing, so it stays at 1.
 */
function buildCpus(): number {
	const parsed = Number.parseInt(process.env.NEXT_BUILD_CPUS ?? "", 10)
	if (!Number.isFinite(parsed) || parsed < 1) return 1
	return Math.min(parsed, 4)
}

/** @type {import("next").NextConfig} */
const config: NextConfig = {
	typedRoutes: true,
	outputFileTracingRoot: monorepoRoot,
	turbopack: {
		root: monorepoRoot,
	},

	/**
	 * Local `pnpm dev` / `pnpm start` without nginx: proxy `/api/*` and `/socket.io/*`
	 * through Next so the browser stays same-origin (`:3001`). Session cookies then attach
	 * to `fetch("/api/...")`. Set `BACKEND_PROXY_ORIGIN` to the Nest origin.
	 * Docker staging/production split `/api` to Nest at nginx (`docker/nginx/staging-edge.conf`);
	 * these rewrites are not on the public request path there. RSC still uses INTERNAL_API_BASE_URL.
	 */
	async rewrites() {
		const backend = DEV_BACKEND_ORIGIN.replace(/\/$/, "")
		return [
			{ source: "/api/v1/metrics", destination: "/404" },
			{ source: "/api/v1/docs", destination: "/404" },
			{ source: "/api/v1/spec.json", destination: "/404" },
			{ source: "/api/v1/internal/:path*", destination: "/404" },
			{ source: "/api/:path*", destination: `${backend}/api/:path*` },
			{ source: "/socket.io", destination: `${backend}/socket.io` },
			{ source: "/socket.io/:path*", destination: `${backend}/socket.io/:path*` },
		]
	},

	async redirects() {
		return [
			// Sidebar labels now match these paths. Old URLs 308, and Next forwards the query.
			...portalRedirectRules(),
			{ source: "/sessions", destination: "/appointments", permanent: false },
			{ source: "/sessions/:path*", destination: "/appointments", permanent: false },
			...authRedirects(),
		]
	},

	/** Enables hot reloading for local packages without a build step.
	 *  Do not add unused workspace packages — each one expands Turbopack's graph. */
	transpilePackages: [
		"@cla404/full-calendar-availability",
		"@repo/auth",
		"@repo/contracts",
		"@repo/signing-ui",
		"@t3-oss/env-core",
		"@t3-oss/env-nextjs",
		"nextstepjs",
	],

	/**
	 * Tree-shake large barrel packages during compile. Speeds cold route
	 * compiles that pull icon/date/chart libraries.
	 */
	experimental: {
		optimizePackageImports: [
			"@hugeicons/core-free-icons",
			"@hugeicons/react",
			"date-fns",
			"recharts",
			"motion",
		],
		/**
		 * Next's TypeScript CLI parser can receive empty stdout from `tsc --showConfig`
		 * under this workspace's Node/TypeScript combination even though `pnpm exec tsc`
		 * succeeds. Use the TypeScript compiler API path for production builds.
		 */
		useTypeScriptCli: false,
		/**
		 * Persist Turbopack artifacts across restarts… except on long-lived Mac
		 * sessions the on-disk cache can grow to multiple GB and busy-spin the
		 * next-server (we measured ~410% CPU + 1.8GB RSS). Keep off in this repo;
		 * clear `apps/web/.next` if compiles hang again.
		 * @see https://github.com/vercel/next.js/issues/81161
		 */
		turbopackFileSystemCacheForDev: false,
		/**
		 * Low-memory production build (the 16 GB staging host has 8 GB swap; `next build --webpack`
		 * was OOM-killed at ~12.8 GB RSS). `webpackMemoryOptimizations` trades slightly slower
		 * compiles for a smaller webpack heap/cache. `cpus: 1` stops Next from spawning one
		 * static-generation/compile worker per core, each with its own copy of the module graph.
		 */
		webpackMemoryOptimizations: true,
		cpus: buildCpus(),
		/** Server source maps are not used in production here and inflate build memory. */
		serverSourceMaps: false,
	},

	/** Browser source maps are large to generate; keep off (explicit, matches Next's default). */
	productionBrowserSourceMaps: false,

	images: {
		localPatterns: [{ pathname: "/**" }],
	},

	async headers() {
		return [{ source: "/:path*", headers: securityHeaders }]
	},

	/** React Compiler adds meaningful per-module cost in `next dev`; keep for production. */
	reactCompiler: process.env.NODE_ENV === "production",

	// Dev compile/route indicator. Set `false` for demos if it clashes with branding.
	devIndicators: { position: "bottom-left" },

	/**
	 * Next's webpack re-wraps pdfjs-dist 5.4.296 and throws
	 * `Object.defineProperty called on non-object`, so react-pdf's import
	 * rejects and the plotter stays on "Loading document...". Load that build
	 * as a static module instead. The app's pdf.js 6.x imports are not redirected.
	 */
	webpack: webpackConfig => {
		const pdfjsBrowser = path.join(monorepoRoot, "apps/web/lib/pdfjs-dist-browser.mjs")
		type ResolveData = { request?: string; context?: string }
		type ModuleFactory = {
			hooks: {
				beforeResolve: {
					tap: (name: string, callback: (data: ResolveData | undefined) => void) => void
				}
			}
		}
		webpackConfig.plugins.push({
			apply(compiler: {
				hooks: {
					normalModuleFactory: {
						tap: (name: string, callback: (factory: ModuleFactory) => void) => void
					}
				}
			}) {
				compiler.hooks.normalModuleFactory.tap("Pdfjs5296BrowserBuild", factory => {
					factory.hooks.beforeResolve.tap("Pdfjs5296BrowserBuild", resolveData => {
						if (!resolveData || resolveData.request !== "pdfjs-dist") return
						const context = resolveData.context ?? ""
						if (!context.includes("react-pdf@10")) return
						resolveData.request = pdfjsBrowser
					})
				})
			},
		})
		return webpackConfig
	},
}

/**
 * Sentry build-time wrapping: source-map generation + upload happens only when
 * `SENTRY_AUTH_TOKEN` is present (deploy builds), so CI and local builds are
 * untouched. Maps are deleted after upload — they never ship.
 *
 * OOM fallback: source-map generation adds webpack memory pressure on top of the
 * low-memory settings above. If `next build` is OOM-killed on the staging host
 * again, set `sourcemaps.disable: true` (or unset SENTRY_AUTH_TOKEN for the
 * build) and redeploy — errors still report, just with minified client stacks.
 */
export default withSentryConfig(config, {
	// Org/project/token come from SENTRY_ORG / SENTRY_PROJECT / SENTRY_AUTH_TOKEN env vars.
	telemetry: false,
	// Keep OFF: widening upload scope grows build memory on the 16 GB swapless host.
	widenClientFileUpload: false,
	sourcemaps: {
		disable: !process.env.SENTRY_AUTH_TOKEN,
		deleteSourcemapsAfterUpload: true,
	},
	/**
	 * Browser events POST to `/monitoring` same-origin instead of directly to Sentry,
	 * so ad blockers can't drop them. `proxy.ts` short-circuits this path; nginx must
	 * route it to the web upstream (it is not under `/api`, so the default web
	 * location already applies).
	 */
	tunnelRoute: "/monitoring",
})
