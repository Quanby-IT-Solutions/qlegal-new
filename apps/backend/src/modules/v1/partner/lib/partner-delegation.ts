import { createHmac } from "node:crypto"

type DelegatedRoute = {
	methods: readonly string[] | "*"
	pattern: RegExp
}

const READ = ["GET", "HEAD"] as const

/**
 * Routes (relative to `/api/v1`) a partner may call on behalf of a linked user.
 * Everything else is denied — admin, auth, partner-connect, profile mutation, messaging, etc.
 */
const DELEGATED_ROUTES: readonly DelegatedRoute[] = [
	{ methods: "*", pattern: /^\/document-review-requests(\/.*)?$/ },
	{ methods: ["POST"], pattern: /^\/files\/(for-notary|for-open-upload)$/ },
	{ methods: READ, pattern: /^\/files\/[^/]+$/ },
	{ methods: "*", pattern: /^\/quicksign(\/.*)?$/ },
	{ methods: "*", pattern: /^\/appointments(\/.*)?$/ },
	{ methods: "*", pattern: /^\/sessions(\/.*)?$/ },
	{ methods: "*", pattern: /^\/wallet(?!\/request-refund)(\/.*)?$/ },
	{ methods: "*", pattern: /^\/tokens(\/.*)?$/ },
	{ methods: "*", pattern: /^\/signed(\/.*)?$/ },
	{ methods: "*", pattern: /^\/verify(\/.*)?$/ },
	{ methods: READ, pattern: /^\/registry(\/.*)?$/ },
	{ methods: READ, pattern: /^\/enp-document-types(\/.*)?$/ },
	{ methods: READ, pattern: /^\/platform-modules(\/.*)?$/ },
	{
		methods: READ,
		pattern: /^\/profile\/(me|bootstrap|identity-history|identity-latest-workflow-flags)$/,
	},
]

/** Returns true when `method` + `pathname` (full path, e.g. `/api/v1/quicksign/abc`) may be delegated. */
export function isDelegatedRouteAllowed(method: string, pathname: string): boolean {
	const match = /^\/api\/v1(\/.*)$/.exec(pathname)
	const relative = match?.[1]
	if (!relative) return false
	if (relative.includes("..") || relative.includes("//")) return false

	const upper = method.toUpperCase()
	return DELEGATED_ROUTES.some(
		route =>
			route.pattern.test(relative) && (route.methods === "*" || route.methods.includes(upper))
	)
}

/** Same format as better-call `signCookieValue`: `encodeURIComponent(token + "." + base64(hmac))`. */
export function signSessionCookieValue(token: string, secret: string): string {
	const signature = createHmac("sha256", secret).update(token).digest("base64")
	return encodeURIComponent(`${token}.${signature}`)
}
