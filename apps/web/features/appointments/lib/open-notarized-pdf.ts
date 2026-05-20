import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

/** Backend returns 425 when DocOnChain vault has not published the sealed PDF yet. */
const RETRYABLE_NOTARIZED_PDF_STATUS = new Set([425, 503])

const DEFAULT_MAX_ATTEMPTS = 12
const INITIAL_RETRY_DELAY_MS = 1_500
const MAX_RETRY_DELAY_MS = 6_000

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) {
			reject(new DOMException("Aborted", "AbortError"))
			return
		}
		const id = window.setTimeout(resolve, ms)
		signal?.addEventListener(
			"abort",
			() => {
				window.clearTimeout(id)
				reject(new DOMException("Aborted", "AbortError"))
			},
			{ once: true }
		)
	})
}

async function notarizedPdfErrorMessage(res: Response): Promise<string> {
	const fallback = `Could not load notarized PDF (${res.status})`
	try {
		const cloned = res.clone()
		const json = (await cloned.json()) as { error?: { message?: string }; message?: string }
		const msg = json?.error?.message ?? json?.message
		if (typeof msg === "string" && msg.trim()) return msg.trim()
	} catch {
		/* not JSON */
	}
	const text = await res.text().catch(() => "")
	return text.trim().slice(0, 240) || fallback
}

function isValidPdfBlob(blob: Blob): boolean {
	const type = blob.type.toLowerCase()
	if (type.includes("json") || type.includes("html")) return false
	return blob.size >= 256
}

/**
 * Fetches the sealed PDF through our API proxy (cookies included).
 * Retries on 425/503 while DocOnChain finishes publishing the vault PDF.
 */
export async function fetchNotarizedPdfBlob(
	url: string,
	opts?: { signal?: AbortSignal; maxAttempts?: number }
): Promise<Blob> {
	const maxAttempts = opts?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS
	let delayMs = INITIAL_RETRY_DELAY_MS

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		if (opts?.signal?.aborted) {
			throw new DOMException("Aborted", "AbortError")
		}

		const res = await fetch(url, { credentials: "include", signal: opts?.signal })

		if (res.ok) {
			const blob = await res.blob()
			if (!isValidPdfBlob(blob)) {
				if (attempt < maxAttempts) {
					await sleep(delayMs, opts?.signal)
					delayMs = Math.min(Math.round(delayMs * 1.35), MAX_RETRY_DELAY_MS)
					continue
				}
				throw new Error(
					"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again."
				)
			}
			return blob
		}

		if (RETRYABLE_NOTARIZED_PDF_STATUS.has(res.status) && attempt < maxAttempts) {
			await sleep(delayMs, opts?.signal)
			delayMs = Math.min(Math.round(delayMs * 1.35), MAX_RETRY_DELAY_MS)
			continue
		}

		throw new Error(await notarizedPdfErrorMessage(res))
	}

	throw new Error(
		"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again."
	)
}

export function openBlobPdfInNewTab(blobUrl: string): boolean {
	const opened = window.open(blobUrl, "_blank", "noopener,noreferrer")
	return Boolean(opened)
}

export async function openNotarizedPdfFromApiUrl(
	url: string,
	opts?: { cachedBlobUrl?: string | null; signal?: AbortSignal }
): Promise<void> {
	let blobUrl = opts?.cachedBlobUrl?.trim() || null
	let ownedBlobUrl = false
	if (!blobUrl) {
		const blob = await fetchNotarizedPdfBlob(url, { signal: opts?.signal })
		blobUrl = URL.createObjectURL(blob)
		ownedBlobUrl = true
	}
	if (!openBlobPdfInNewTab(blobUrl)) {
		if (ownedBlobUrl) URL.revokeObjectURL(blobUrl)
		throw new Error("Could not open the PDF. Allow pop-ups for this site and try again.")
	}
}

export async function downloadNotarizedPdfFromApiUrl(
	url: string,
	filename: string,
	opts?: { signal?: AbortSignal }
): Promise<void> {
	const blob = await fetchNotarizedPdfBlob(url, opts)
	const blobUrl = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = blobUrl
	anchor.download = filename
	anchor.rel = "noopener"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	URL.revokeObjectURL(blobUrl)
}

export function prefetchNotarizedPdfBlob(
	url: string,
	onReady: (blobUrl: string) => void,
	onError?: (err: unknown) => void
): () => void {
	const controller = new AbortController()
	let cancelled = false

	void fetchNotarizedPdfBlob(url, { signal: controller.signal, maxAttempts: 20 })
		.then(blob => {
			if (cancelled) return
			onReady(URL.createObjectURL(blob))
		})
		.catch(err => {
			if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return
			onError?.(err)
		})

	return () => {
		cancelled = true
		controller.abort()
	}
}

export function notarizedPdfOpenErrorMessage(err: unknown): string {
	return getOrpcMutationErrorMessage(
		err,
		"Could not open the notarized PDF. Wait a moment and try again."
	)
}
