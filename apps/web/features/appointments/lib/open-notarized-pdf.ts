import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

/** Backend returns 425 when DocOnChain vault has not published the sealed PDF yet. */
const RETRYABLE_NOTARIZED_PDF_STATUS = new Set([425, 503])

/**
 * User-initiated View/Download — patient while DocOnChain publishes the seal.
 *
 * **Counted against the wait the server already did, not from zero.** A 425 comes back only
 * after `awaitResolvedNotarizedPdfBytes` has itself slept through its whole retry ladder —
 * about 166s of backoff plus a vault probe on each pass. Re-issuing the request repeats that
 * ladder, so attempts here multiply rather than add: at 24 the spinner could sit on
 * "Opening notarized PDF…" for the better part of an hour before saying anything, which reads
 * as a hang and not as a document that is not published yet. Three bounds the worst case to
 * minutes while still covering a seal that lands moments after the first ask.
 */
const DEFAULT_MAX_ATTEMPTS = 3
const DEFAULT_INITIAL_RETRY_DELAY_MS = 1_000
const DEFAULT_MAX_RETRY_DELAY_MS = 4_000
const DEFAULT_RETRY_BACKOFF = 1.25

/**
 * Notarial book / registry — backend already waits; nested client retries made View look stuck
 * on "Loading PDF…" for many minutes.
 */
const REGISTRY_MAX_ATTEMPTS = 2
const REGISTRY_FETCH_TIMEOUT_MS = 90_000

/** Background prefetch — fewer retries to avoid hammering the API. */
const PREFETCH_MAX_ATTEMPTS = 6
const PREFETCH_INITIAL_RETRY_DELAY_MS = 500
const PREFETCH_MAX_RETRY_DELAY_MS = 2_000

const CLIENT_BLOB_CACHE_TTL_MS = 30 * 60 * 1000

const clientBlobCache = new Map<string, { blob: Blob; expiresAt: number }>()
const inFlightByUrl = new Map<string, Promise<Blob>>()
/** After a failed prefetch, avoid repeating the same URL for a short window. */
const prefetchFailureUntil = new Map<string, number>()
const PREFETCH_FAILURE_COOLDOWN_MS = 60_000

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
	clientBlobCache.delete(notarizedPdfCacheKey(url))
}

/**
 * Puts the server's own diagnosis where whoever is debugging will actually see it.
 *
 * **A 425 is the one refusal that looks identical for opposite causes** — a document nobody
 * has sealed, and a sealed document our seal check refused. The backend distinguishes them
 * and sends `vendor` and `reason` in `error.details`, but that body is only visible in the
 * Network tab, so every report of this arrives as a console paste that cannot answer it.
 * One `console.warn` turns those pastes into evidence.
 *
 * Diagnosis only — no token, no link, no signer. The user still sees the sentence.
 */
async function logNotarizedPdfDiagnosis(res: Response): Promise<void> {
	try {
		const json = (await res.clone().json()) as {
			error?: { details?: { reason?: unknown; vendor?: unknown } }
		}
		const details = json?.error?.details
		const reason = typeof details?.reason === "string" ? details.reason : null
		const vendor = typeof details?.vendor === "string" ? details.vendor : null
		if (!reason && !vendor) return
		console.warn(
			`[notarized-pdf] ${res.status} vendor=${vendor ?? "unknown"} reason=${reason ?? "unstated"}`
		)
	} catch {
		/* not JSON — nothing to report */
	}
}

async function notarizedPdfErrorMessage(res: Response): Promise<string> {
	const fallback = `Could not load notarized PDF (${res.status})`
	try {
		const cloned = res.clone()
		const json = (await cloned.json()) as {
			error?: { message?: string | string[] }
			message?: string
		}
		const nested = json?.error?.message
		const msg = Array.isArray(nested) ? nested.join(" ") : (nested ?? json?.message)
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
				throw new Error(
					"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again."
				)
			}
			return blob
		}

		if (RETRYABLE_NOTARIZED_PDF_STATUS.has(res.status)) {
			// Logged on every attempt, not only the last: the reason can change between them
			// (a stored copy appearing, a token finally minting), and the sequence is the story.
			await logNotarizedPdfDiagnosis(res)
		}

		if (RETRYABLE_NOTARIZED_PDF_STATUS.has(res.status) && attempt < maxAttempts) {
			await sleep(delayMs, opts?.signal)
			delayMs = Math.min(Math.round(delayMs * retryBackoff), maxRetryDelayMs)
			continue
		}

		throw new Error(await notarizedPdfErrorMessage(res))
	}

	throw new Error(
		"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again."
	)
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
		if (opts?.maxAttempts !== undefined && opts.maxAttempts <= PREFETCH_MAX_ATTEMPTS) {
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
      border-top-color: #8b30ec;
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
		onError?.(
			new Error(
				"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again."
			)
		)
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
	return getOrpcMutationErrorMessage(
		err,
		"Could not open the notarized PDF. Wait a moment and try again."
	)
}
