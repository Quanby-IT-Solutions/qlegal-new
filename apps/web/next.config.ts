import "dotenv/config"

import type { NextConfig } from "next"
import path from "node:path"

import "./env"

/** Nest origin for dev API proxy (server-side only; default Nest listen address). */
const DEV_BACKEND_ORIGIN = process.env.BACKEND_PROXY_ORIGIN ?? "http://localhost:3000"

/** @type {import("next").NextConfig} */
const config: NextConfig = {
	typedRoutes: true,
	output: "standalone",
	outputFileTracingRoot: path.resolve(import.meta.dirname, "../../"),

	/**
	 * Local dev: proxy `/api/*` through Next so the browser stays same-origin (`:3001`).
	 * Session cookies set by Better Auth on `localhost` then attach to `fetch("/api/...")`.
	 */
	async rewrites() {
		if (process.env.NODE_ENV !== "development") {
			return []
		}
		return [
			{
				source: "/api/:path*",
				destination: `${DEV_BACKEND_ORIGIN.replace(/\/$/, "")}/api/:path*`,
			},
			// Socket.IO rides on Nest (same host as BACKEND_PROXY_ORIGIN); browser stays same-origin via :3001.
			{
				source: "/socket.io/:path*",
				destination: `${DEV_BACKEND_ORIGIN.replace(/\/$/, "")}/socket.io/:path*`,
			},
		]
	},

	async redirects() {
		return [
			{ source: "/sessions", destination: "/appointments", permanent: false },
			{ source: "/sessions/:path*", destination: "/appointments", permanent: false },
		]
	},

	/** Enables hot reloading for local packages without a build step */
	transpilePackages: [
		"@repo/auth",
		"@repo/backend",
		"@repo/contracts",
		"@repo/db",
		"@t3-oss/env-core",
		"@t3-oss/env-nextjs",
	],

	typescript: { ignoreBuildErrors: true },
	reactCompiler: true,

	devIndicators: {
		position: "bottom-right",
	},
}

export default config
