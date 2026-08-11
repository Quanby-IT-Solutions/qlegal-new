import "dotenv/config"

import type { NextConfig } from "next"
import path from "node:path"

import "./env"

/** Nest origin for dev API proxy (server-side only; default Nest listen address). */
const DEV_BACKEND_ORIGIN = process.env.BACKEND_PROXY_ORIGIN ?? "http://127.0.0.1:3080"

/** Monorepo root (pnpm-lock.yaml / workspace packages). Required so Turbopack does not
 *  mis-infer `apps/web/app` as the project directory. */
const monorepoRoot = path.resolve(import.meta.dirname, "../..")

/** @type {import("next").NextConfig} */
const config: NextConfig = {
	typedRoutes: true,
	output: "standalone",
	outputFileTracingRoot: monorepoRoot,
	turbopack: {
		root: monorepoRoot,
	},

	/**
	 * Proxy `/api/*` and `/socket.io/*` through Next so the browser stays same-origin (`:3001`).
	 * Session cookies set by Better Auth on the same host then attach to `fetch("/api/...")`.
	 * Runs in dev AND prod (`pnpm start`) — set `BACKEND_PROXY_ORIGIN` to point at the Nest origin.
	 */
	async rewrites() {
		const backend = DEV_BACKEND_ORIGIN.replace(/\/$/, "")
		return [
			{ source: "/api/:path*", destination: `${backend}/api/:path*` },
			{ source: "/socket.io", destination: `${backend}/socket.io` },
			{ source: "/socket.io/:path*", destination: `${backend}/socket.io/:path*` },
		]
	},

	async redirects() {
		return [
			{ source: "/sessions", destination: "/appointments", permanent: false },
			{ source: "/sessions/:path*", destination: "/appointments", permanent: false },
		]
	},

	/** Enables hot reloading for local packages without a build step.
	 *  Do not add unused workspace packages — each one expands Turbopack's graph. */
	transpilePackages: [
		"@repo/auth",
		"@repo/contracts",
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
		 * Persist Turbopack artifacts across restarts… except on long-lived Mac
		 * sessions the on-disk cache can grow to multiple GB and busy-spin the
		 * next-server (we measured ~410% CPU + 1.8GB RSS). Keep off in this repo;
		 * clear `apps/web/.next` if compiles hang again.
		 * @see https://github.com/vercel/next.js/issues/81161
		 */
		turbopackFileSystemCacheForDev: false,
	},

	images: {
		localPatterns: [{ pathname: "/**" }],
	},

	/** React Compiler adds meaningful per-module cost in `next dev`; keep for production. */
	reactCompiler: process.env.NODE_ENV === "production",

	// Dev compile/route indicator. Set `false` for demos if it clashes with branding.
	devIndicators: { position: "bottom-left" },
}

export default config
