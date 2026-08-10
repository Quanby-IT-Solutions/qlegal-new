import { UNSUPPORTED_BROWSER_HTML } from "@/core/lib/unsupported-browser-html"

/**
 * Reliable HTML response for unsupported browsers (and direct visits).
 * Prefer this over rewriting to `public/*.html`, which can 500 under proxy.
 */
export function GET() {
	return new Response(UNSUPPORTED_BROWSER_HTML, {
		status: 200,
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-store",
		},
	})
}
