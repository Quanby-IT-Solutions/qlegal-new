import { env } from "@/env"

export type NotarialRequestUploadSlot =
	| "valid_id"
	| "authority"
	| "notarized_document"
	| "payment_proof"

function apiBase(): string {
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

/** A client upload on a request, read through the request (access checked server-side). */
export function notarialRequestUploadUrl(id: string, slot: NotarialRequestUploadSlot): string {
	return `${apiBase()}/v1/notarial-request-files/${encodeURIComponent(id)}/uploads/${slot}`
}

/** The released Certified True Copy (sealed notarized PDF). */
export function notarialRequestReleasedCopyUrl(id: string, download = false): string {
	const url = `${apiBase()}/v1/notarial-request-files/${encodeURIComponent(id)}/released-copy`
	return download ? `${url}?download=1` : url
}

/** The ENP's own sealed PDF of the ENB entry, from their notarial book. */
export function registryActNotarizedPdfUrl(registryActId: string): string {
	return `${apiBase()}/v1/registry/acts/${encodeURIComponent(registryActId)}/notarized-pdf`
}

/** Fetch a session-protected file and open it in a new tab (PDF or image). */
export async function openProtectedFile(url: string): Promise<void> {
	const tab = window.open("", "_blank")
	try {
		const res = await fetch(url, { credentials: "include" })
		if (!res.ok) {
			let message = "Could not open the file."
			try {
				const body = (await res.json()) as { message?: string }
				if (body?.message) message = body.message
			} catch {
				// not JSON
			}
			throw new Error(message)
		}
		const blobUrl = URL.createObjectURL(await res.blob())
		if (tab) tab.location.href = blobUrl
		else window.open(blobUrl, "_blank", "noopener")
		setTimeout(() => URL.revokeObjectURL(blobUrl), 120_000)
	} catch (e) {
		tab?.close()
		throw e
	}
}
