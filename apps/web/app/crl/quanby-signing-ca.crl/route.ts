import { getServerApiUrl } from "@/core/lib/server-utils"

/** Always asked of Nest; the CRL changes when a certificate is revoked. */
export const dynamic = "force-dynamic"

const UPSTREAM_TIMEOUT_MS = 10_000

function unavailable(status: number): Response {
	return new Response("The certificate revocation list is not available.", {
		status,
		headers: {
			"content-type": "text/plain; charset=utf-8",
			"cache-control": "no-store",
			"retry-after": "60",
		},
	})
}

/**
 * CRL distribution point of the Quanby Signing CA certificates:
 * `https://<web host>/crl/quanby-signing-ca.crl`.
 *
 * The edge sends only `/api/*` to Nest, so this path lands on Next. It forwards
 * to the backend's public `GET /api/v1/pki/crl/quanby-signing-ca.crl`, which
 * signs the list with the issuing CA, and returns the DER bytes untouched. No
 * cookies are sent and none are needed.
 */
export async function GET(): Promise<Response> {
	let upstream: Response
	try {
		upstream = await fetch(`${getServerApiUrl()}/pki/crl/quanby-signing-ca.crl`, {
			headers: { accept: "application/pkix-crl" },
			cache: "no-store",
			signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
		})
	} catch {
		return unavailable(502)
	}
	if (!upstream.ok) return unavailable(upstream.status === 503 ? 503 : 502)

	const der = await upstream.arrayBuffer()
	return new Response(der, {
		status: 200,
		headers: {
			"content-type": "application/pkix-crl",
			"content-length": String(der.byteLength),
			"cache-control": "public, max-age=300",
		},
	})
}
