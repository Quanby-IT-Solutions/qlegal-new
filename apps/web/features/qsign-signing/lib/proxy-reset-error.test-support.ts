import { createORPCClient } from "@orpc/client"
import { OpenAPILink } from "@orpc/openapi-client/fetch"

import { v1Contract } from "@repo/contracts"

/**
 * The response the Next proxy sends when its upstream socket is reset (ECONNRESET): status 500,
 * a few milliseconds after the request, the plain text `Internal Server Error`, and no
 * `content-type` header. A `Uint8Array` body keeps `Response` from adding `text/plain`.
 */
export function proxyResetResponse(): Response {
	return new Response(new TextEncoder().encode("Internal Server Error"), { status: 500 })
}

/**
 * The error the real oRPC client (the app's `OpenAPILink` over `v1Contract`, only `fetch`
 * replaced) throws for {@link proxyResetResponse}. Built by running the client, not by hand, so a
 * test that maps it sees exactly what the browser sees.
 */
export async function realProxyResetError(): Promise<unknown> {
	const client = createORPCClient(
		new OpenAPILink(v1Contract, {
			url: "http://app.test/api",
			fetch: async () => proxyResetResponse(),
		})
	) as {
		qsignSigning: {
			getNotarialBackdrop: (scope: {
				kind: "quicksign"
				quicksignProjectId: string
			}) => Promise<unknown>
		}
	}
	try {
		await client.qsignSigning.getNotarialBackdrop({
			kind: "quicksign",
			quicksignProjectId: "qs-1",
		})
	} catch (error) {
		return error
	}
	throw new Error("The stubbed 500 did not make the oRPC client throw.")
}
