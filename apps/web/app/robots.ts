import type { MetadataRoute } from "next"

import { env } from "@/env"

/** Authenticated workspaces carry client documents and notarial records — keep them out of the index. */
const PRIVATE_PATHS = [
	"/admin",
	"/secretary",
	"/compliance",
	"/dashboard",
	"/settings",
	"/profile",
	"/qchat",
	"/messages",
	"/transactions",
	"/templates",
	"/registry",
	"/recordings",
	"/notarized",
	"/signed",
	"/appointments",
	"/ien-session",
	"/quicksign",
	"/enb-access",
	"/tokens",
	"/sales",
	"/warehouse",
	"/accounting",
	"/login",
	"/api/",
]

export default function robots(): MetadataRoute.Robots {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")

	return {
		rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE_PATHS }],
		sitemap: `${base}/sitemap.xml`,
	}
}
