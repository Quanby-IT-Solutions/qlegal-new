import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

/**
 * Backend returns 425 when the sealed PDF is still publishing. 502/504 are gateway
 * timeouts while the backend waits on the seal — same processing state for the user.
 */
const RETRYABLE_NOTARIZED_PDF_STATUS = new Set([425, 502, 503, 504])

/** D2 — lag after notarization is a processing state, not a failure. */
export const NOTARIZED_PDF_PROCESSING_MESSAGE =
	"Please wait, your document is still processing. We will notify you once your document is ready."

export const NOTARIZED_PDF_OPEN_FAILED_MESSAGE =
	"Could not open the notarized document. Please try again in a moment."

const LEGACY_NOT_READY_MESSAGE_RE =
	/still processing|has not published|not ready to view|not ready yet|try View again/i

export class NotarizedPdfHttpError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message)
		this.name = "NotarizedPdfHttpError"
	}
}

/** True for sealed-PDF still publishing / transient load; false for auth, not-found, hard server errors. */
export function isNotarizedPdfNotReadyError(e: unknown): boolean {
	if (e instanceof NotarizedPdfHttpError) {
		return RETRYABLE_NOTARIZED_PDF_STATUS.has(e.status)
	}
	// Network blips while the seal is publishing — keep prefetch retrying.
	if (e instanceof TypeError) return true
	if (e instanceof Error) {
		return (
			e.message === NOTARIZED_PDF_PROCESSING_MESSAGE || LEGACY_NOT_READY_MESSAGE_RE.test(e.message)
		)
	}
	return false
}

/** User-initiated View/Download — patient while the sealed PDF publishes. */
const DEFAULT_MAX_ATTEMPTS = 24
const DEFAULT_INITIAL_RETRY_DELAY_MS = 1_000
const DEFAULT_MAX_RETRY_DELAY_MS = 4_000
const DEFAULT_RETRY_BACKOFF = 1.25

/**
 * Notarial book / registry — backend already waits; nested client retries made View look stuck
 * on "Loading PDF…" for many minutes.
 */
const REGISTRY_MAX_ATTEMPTS = 1
const REGISTRY_FETCH_TIMEOUT_MS = 90_000

/** Background prefetch — fewer retries to avoid hammering the API. */
const PREFETCH_MAX_ATTEMPTS = 6
const PREFETCH_INITIAL_RETRY_DELAY_MS = 500
const PREFETCH_MAX_RETRY_DELAY_MS = 2_000

const CLIENT_BLOB_CACHE_TTL_MS = 30 * 60 * 1000

const clientBlobCache = new Map<string, { blob: Blob; expiresAt: number }>()
/** Inline View responses expose `X-Qlegal-Document-Password` for pdf.js unlock (CORS exposed). */
const documentPasswordByCacheKey = new Map<string, string | null>()
const inFlightByUrl = new Map<string, Promise<Blob>>()
/** After a failed prefetch, avoid repeating the same URL for a short window. */
const prefetchFailureUntil = new Map<string, number>()
const PREFETCH_FAILURE_COOLDOWN_MS = 60_000
const DOCUMENT_PASSWORD_HEADER = "X-Qlegal-Document-Password"

function isPrefetchOnFailureCooldown(url: string): boolean {
	const until = prefetchFailureUntil.get(url)
	if (!until) return false
	if (until <= Date.now()) {
		prefetchFailureUntil.delete(url)
		return false
	}
	return true
}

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

function withTimeoutSignal(
	timeoutMs: number | undefined,
	outer?: AbortSignal
): { signal?: AbortSignal; cancel: () => void } {
	if (!timeoutMs || timeoutMs <= 0) {
		return { signal: outer, cancel: () => undefined }
	}
	const controller = new AbortController()
	const timer = window.setTimeout(() => controller.abort(), timeoutMs)
	const onOuterAbort = () => controller.abort()
	if (outer) {
		if (outer.aborted) controller.abort()
		else outer.addEventListener("abort", onOuterAbort, { once: true })
	}
	return {
		signal: controller.signal,
		cancel: () => {
			window.clearTimeout(timer)
			outer?.removeEventListener("abort", onOuterAbort)
		},
	}
}

function getCachedClientBlob(url: string): Blob | null {
	const key = notarizedPdfCacheKey(url)
	const hit = clientBlobCache.get(key)
	if (!hit) return null
	if (hit.expiresAt <= Date.now()) {
		clientBlobCache.delete(key)
		return null
	}
	return hit.blob
}

function setCachedClientBlob(url: string, blob: Blob): void {
	clientBlobCache.set(notarizedPdfCacheKey(url), {
		blob,
		expiresAt: Date.now() + CLIENT_BLOB_CACHE_TTL_MS,
	})
}

/** View and download hit the same API bytes — share one cache slot (download only changes Content-Disposition). */
function notarizedPdfCacheKey(url: string): string {
	try {
		const parsed = new URL(url, "http://local")
		parsed.searchParams.delete("download")
		const search = parsed.searchParams.toString()
		return `${parsed.pathname}${search ? `?${search}` : ""}`
	} catch {
		return url.replace(/([?&])download=(?:1|true|attachment)(&|$)/i, "$1").replace(/[?&]$/, "")
	}
}

/** Drop any in-session cached blob for this notarized PDF (e.g. when signing just completed). */
export function invalidateNotarizedPdfClientCache(url: string): void {
	const key = notarizedPdfCacheKey(url)
	clientBlobCache.delete(key)
	documentPasswordByCacheKey.delete(key)
}

/**
 * Open-password from the last successful inline notarized-PDF fetch for this URL
 * (`X-Qlegal-Document-Password`). Used to unlock sealed PDFs in the in-app viewer.
 */
export function getNotarizedPdfDocumentPassword(url: string): string | null {
	return documentPasswordByCacheKey.get(notarizedPdfCacheKey(url)) ?? null
}

/**
 * User-facing message for a failed notarized-PDF response. Only a readable backend
 * `message` string is shown; raw bodies (HTML gateway pages, `{}`, JSON) and status
 * codes go to the console, never to the UI.
 */
export async function notarizedPdfErrorMessage(res: Response): Promise<string> {
	const text = await res.text().catch(() => "")
	try {
		const json = JSON.parse(text) as {
			error?: { message?: unknown }
			message?: unknown
		}
		const nested = json?.error?.message
		const msg = Array.isArray(nested)
			? nested.filter(m => typeof m === "string").join(" ")
			: typeof nested === "string"
				? nested
				: json?.message
		if (typeof msg === "string" && msg.trim()) return msg.trim()
	} catch {
		/* not JSON */
	}
	// eslint-disable-next-line no-console -- keep raw status/body for QA/devs; never shown in UI
	console.warn(`Notarized PDF request failed (${res.status}):`, text.trim().slice(0, 240))
	return NOTARIZED_PDF_OPEN_FAILED_MESSAGE
}

function isValidPdfBlob(blob: Blob): boolean {
	const type = blob.type.toLowerCase()
	if (type.includes("json") || type.includes("html")) return false
	return blob.size >= 256
}

type FetchNotarizedPdfOptions = {
	signal?: AbortSignal
	maxAttempts?: number
	initialRetryDelayMs?: number
	maxRetryDelayMs?: number
	retryBackoff?: number
	/** User-initiated View/Download — skip a stale in-session blob from before the seal published. */
	bypassCache?: boolean
	/** Abort the fetch if it exceeds this many ms (registry uses this so Loading cannot stick forever). */
	timeoutMs?: number
	/** Caller runs its own retry loop; don't put the URL on the background-prefetch failure cooldown. */
	skipFailureCooldown?: boolean
}

async function fetchNotarizedPdfBlobFromNetwork(
	url: string,
	opts?: FetchNotarizedPdfOptions
): Promise<Blob> {
	const maxAttempts = opts?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS
	let delayMs = opts?.initialRetryDelayMs ?? DEFAULT_INITIAL_RETRY_DELAY_MS
	const maxRetryDelayMs = opts?.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS
	const retryBackoff = opts?.retryBackoff ?? DEFAULT_RETRY_BACKOFF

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
					delayMs = Math.min(Math.round(delayMs * retryBackoff), maxRetryDelayMs)
					continue
				}
				throw new Error(NOTARIZED_PDF_PROCESSING_MESSAGE)
			}
			documentPasswordByCacheKey.set(
				notarizedPdfCacheKey(url),
				res.headers.get(DOCUMENT_PASSWORD_HEADER)?.trim() || null
			)
			return blob
		}

		if (RETRYABLE_NOTARIZED_PDF_STATUS.has(res.status) && attempt < maxAttempts) {
			await sleep(delayMs, opts?.signal)
			delayMs = Math.min(Math.round(delayMs * retryBackoff), maxRetryDelayMs)
			continue
		}

		throw new NotarizedPdfHttpError(res.status, await notarizedPdfErrorMessage(res))
	}

	throw new Error(NOTARIZED_PDF_PROCESSING_MESSAGE)
}

/**
 * Fetches the sealed PDF through our API proxy (cookies included).
 * Reuses in-session blob cache and dedupes concurrent requests for the same URL.
 */
export async function fetchNotarizedPdfBlob(
	url: string,
	opts?: FetchNotarizedPdfOptions
): Promise<Blob> {
	if (!opts?.bypassCache) {
		const cached = getCachedClientBlob(url)
		if (cached) return cached
	}

	const { signal, cancel } = withTimeoutSignal(opts?.timeoutMs, opts?.signal)
	const fetchOpts = signal ? { ...opts, signal } : opts

	const cacheKey = notarizedPdfCacheKey(url)
	let inFlight = opts?.bypassCache ? undefined : inFlightByUrl.get(cacheKey)
	if (!inFlight) {
		inFlight = fetchNotarizedPdfBlobFromNetwork(url, fetchOpts).finally(() => {
			inFlightByUrl.delete(cacheKey)
			cancel()
		})
		if (!opts?.bypassCache) {
			inFlightByUrl.set(cacheKey, inFlight)
		}
	} else {
		// Joined an existing request — drop this caller's unused timeout controller.
		cancel()
	}

	try {
		const blob = await inFlight
		if (!opts?.bypassCache) {
			setCachedClientBlob(url, blob)
		}
		prefetchFailureUntil.delete(url)
		return blob
	} catch (e) {
		cancel()
		if (
			!opts?.skipFailureCooldown &&
			opts?.maxAttempts !== undefined &&
			opts.maxAttempts <= PREFETCH_MAX_ATTEMPTS
		) {
			prefetchFailureUntil.set(url, Date.now() + PREFETCH_FAILURE_COOLDOWN_MS)
		}
		if (e instanceof DOMException && e.name === "AbortError" && opts?.timeoutMs) {
			throw new Error(
				"Loading the notarized PDF timed out. Wait a moment and try View or Download again."
			)
		}
		throw e
	}
}

export function openBlobPdfInNewTab(blobUrl: string): boolean {
	const opened = window.open(blobUrl, "_blank", "noopener,noreferrer")
	return Boolean(opened)
}

const PENDING_PDF_TAB_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Opening notarized PDF…</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      min-height: 100vh;
      margin: 0;
      background: #fafafa;
      color: #444;
    }
    .spinner {
      width: 1.5rem;
      height: 1.5rem;
      border: 2px solid #e5e5e5;
      border-top-color: #2f6bff;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }
    p { font-size: 0.875rem; margin: 0; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="spinner" aria-hidden="true"></div>
  <p role="status">Opening notarized PDF…</p>
</body>
</html>`

/**
 * Open a blank tab synchronously from a click handler (before any `await`).
 * Popup blockers allow this when tied to the user gesture; navigate later after fetch.
 */
export function openNotarizedPdfPendingTab(): Window | null {
	const tab = window.open("about:blank", "_blank")
	if (!tab) return null

	try {
		tab.document.open()
		tab.document.write(PENDING_PDF_TAB_HTML)
		tab.document.close()
	} catch {
		/* about:blank should be same-origin */
	}

	return tab
}

export function closeNotarizedPdfTab(tab: Window | null | undefined): void {
	if (!tab || tab.closed) return
	try {
		tab.close()
	} catch {
		/* ignore */
	}
}

function navigateNotarizedPdfTab(tab: Window, blobUrl: string): void {
	tab.location.replace(blobUrl)
	tab.opener = null
}

export function isNotarizedPdfPopupBlockedError(err: unknown): boolean {
	return err instanceof Error && err.message.includes("Allow pop-ups for this site and try again")
}

export async function openNotarizedPdfFromApiUrl(
	url: string,
	opts?: {
		cachedBlobUrl?: string | null
		signal?: AbortSignal
		bypassCache?: boolean
		maxAttempts?: number
		timeoutMs?: number
		pendingTab?: Window | null
		suppressPopupBlockedError?: boolean
	}
): Promise<void> {
	let blobUrl = opts?.cachedBlobUrl?.trim() || null
	let ownedBlobUrl = false
	if (!blobUrl) {
		const blob = await fetchNotarizedPdfBlob(url, {
			signal: opts?.signal,
			bypassCache: opts?.bypassCache,
			maxAttempts: opts?.maxAttempts,
			timeoutMs: opts?.timeoutMs,
		})
		blobUrl = URL.createObjectURL(blob)
		ownedBlobUrl = true
	}

	const pendingTab = opts?.pendingTab
	if (pendingTab && !pendingTab.closed) {
		try {
			navigateNotarizedPdfTab(pendingTab, blobUrl)
			return
		} catch {
			/* fall through */
		}
	}

	if (openBlobPdfInNewTab(blobUrl)) {
		return
	}

	if (ownedBlobUrl) URL.revokeObjectURL(blobUrl)
	if (opts?.suppressPopupBlockedError) return
	throw new Error("Could not open the PDF. Allow pop-ups for this site and try again.")
}

/** Preferred entry from View buttons — opens a pending tab on click, then fetches and navigates. */
export async function viewNotarizedPdfFromApiUrl(
	url: string,
	opts?: {
		signal?: AbortSignal
		bypassCache?: boolean
		maxAttempts?: number
		timeoutMs?: number
	}
): Promise<void> {
	const pendingTab = openNotarizedPdfPendingTab()
	try {
		await openNotarizedPdfFromApiUrl(url, {
			...opts,
			pendingTab,
			suppressPopupBlockedError: true,
		})
	} catch (e) {
		closeNotarizedPdfTab(pendingTab)
		throw e
	}
}

export async function downloadNotarizedPdfFromApiUrl(
	url: string,
	filename: string,
	opts?: {
		signal?: AbortSignal
		bypassCache?: boolean
		maxAttempts?: number
		timeoutMs?: number
	}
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

/**
 * Notarial book View/Download — backend already patiently resolves; do not nest 24 client retries.
 */
export const registryNotarizedPdfFetchOptions = {
	bypassCache: true as const,
	maxAttempts: REGISTRY_MAX_ATTEMPTS,
	timeoutMs: REGISTRY_FETCH_TIMEOUT_MS,
}

/**
 * Optional background warm-up. Skips when the blob is already cached.
 * Registry rows should not call this on mount — only on View/Download.
 */
export function prefetchNotarizedPdfBlob(
	url: string,
	onReady: (blobUrl: string) => void,
	onError?: (err: unknown) => void
): () => void {
	const cached = getCachedClientBlob(url)
	if (cached) {
		onReady(URL.createObjectURL(cached))
		return () => undefined
	}
	if (isPrefetchOnFailureCooldown(url)) {
		onError?.(new Error(NOTARIZED_PDF_PROCESSING_MESSAGE))
		return () => undefined
	}

	const controller = new AbortController()
	let cancelled = false

	void fetchNotarizedPdfBlob(url, {
		signal: controller.signal,
		maxAttempts: PREFETCH_MAX_ATTEMPTS,
		initialRetryDelayMs: PREFETCH_INITIAL_RETRY_DELAY_MS,
		maxRetryDelayMs: PREFETCH_MAX_RETRY_DELAY_MS,
	})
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

export function notarizedPdfOpenErrorMessage(err: unknown): string | null {
	if (isNotarizedPdfPopupBlockedError(err)) return null
	if (isNotarizedPdfNotReadyError(err)) return NOTARIZED_PDF_PROCESSING_MESSAGE
	return getOrpcMutationErrorMessage(err, NOTARIZED_PDF_OPEN_FAILED_MESSAGE)
}

/** Neutral toast while publishing; error toast only for real failures. */
export function notifyNotarizedPdfOpenFailure(err: unknown): void {
	const message = notarizedPdfOpenErrorMessage(err)
	if (!message) return
	if (isNotarizedPdfNotReadyError(err)) {
		toast.message(message)
		return
	}
	toast.error(message)
}
