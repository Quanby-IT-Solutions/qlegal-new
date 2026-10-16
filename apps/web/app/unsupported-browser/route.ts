import type { NextRequest } from "next/server"

import { detectUnsupportedBrowser } from "@/core/lib/browser-support"
import { renderUnsupportedBrowserHtml } from "@/core/lib/unsupported-browser-html"

/**
 * Reliable HTML response for unsupported browsers (and direct visits).
 * Prefer this over rewriting to `public/*.html`, which can 500 under proxy.
 */
export function GET(req: NextRequest) {
	const info = detectUnsupportedBrowser(req.headers.get("user-agent"))

	return new Response(renderUnsupportedBrowserHtml(info), {
		status: 200,
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-store",
		},
	})
}
