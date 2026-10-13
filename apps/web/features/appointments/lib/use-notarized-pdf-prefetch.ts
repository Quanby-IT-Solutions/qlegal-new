"use client"

import * as React from "react"

import {
	fetchNotarizedPdfBlob,
	isNotarizedPdfNotReadyError,
} from "@/features/appointments/lib/open-notarized-pdf"

const PREFETCH_RETRY_MS = 3_000
const PREFETCH_MAX_RETRY_MS = 8_000
const PREFETCH_MAX_NETWORK_FAILURES = 4
const PREFETCH_MAX_WAIT_MS = 3 * 60_000

/**
 * Background-fetch the sealed notarized PDF so View/Download stay disabled until
 * bytes are actually available (DocOnChain may report "complete" before the vault PDF is ready).
 * Changing `wakeKey` (e.g. after a signing-updated socket event) skips the current retry wait.
 */
export function useNotarizedPdfPrefetch(url: string, enabled: boolean, wakeKey?: unknown) {
	const [cachedBlobUrl, setCachedBlobUrl] = React.useState<string | null>(null)
	const [isReady, setIsReady] = React.useState(false)
	const [isLoading, setIsLoading] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const wakeRef = React.useRef<(() => void) | null>(null)

	const stoppedRef = React.useRef(false)
	const [retryNonce, setRetryNonce] = React.useState(0)

	React.useEffect(() => {
		if (wakeRef.current) {
			wakeRef.current()
		} else if (stoppedRef.current) {
			setRetryNonce(n => n + 1)
		}
	}, [wakeKey])

	React.useEffect(() => {
		if (!enabled || !url.trim()) {
			setIsReady(false)
			setIsLoading(false)
			setError(null)
			return
		}

		let cancelled = false
		const controller = new AbortController()
		stoppedRef.current = false
		setIsLoading(true)
		setIsReady(false)
		setError(null)

		function stopWithError(e: unknown) {
			stoppedRef.current = true
			const message =
				e instanceof Error && e.message ? e.message : "Could not load the notarized PDF."
			setError(message)
			setIsLoading(false)
		}

		function waitForRetry(ms: number): Promise<boolean> {
			return new Promise(resolve => {
				const id = window.setTimeout(() => {
					wakeRef.current = null
					resolve(false)
				}, ms)
				wakeRef.current = () => {
					window.clearTimeout(id)
					wakeRef.current = null
					resolve(true)
				}
			})
		}

		async function loadUntilReady(): Promise<void> {
			let retryMs = PREFETCH_RETRY_MS
			let networkFailures = 0
			const startedAt = Date.now()
			while (!cancelled) {
				try {
					const blob = await fetchNotarizedPdfBlob(url, {
						signal: controller.signal,
						maxAttempts: 1,
						skipFailureCooldown: true,
					})
					if (cancelled) return
					const blobUrl = URL.createObjectURL(blob)
					setCachedBlobUrl(prev => {
						if (prev) URL.revokeObjectURL(prev)
						return blobUrl
					})
					setIsReady(true)
					setIsLoading(false)
					return
				} catch (e) {
					if (cancelled || (e instanceof DOMException && e.name === "AbortError")) return
					if (!isNotarizedPdfNotReadyError(e)) {
						stopWithError(e)
						return
					}
					if (e instanceof TypeError) {
						networkFailures += 1
						if (networkFailures >= PREFETCH_MAX_NETWORK_FAILURES) {
							stopWithError(
								new Error(
									"Could not reach the server to load the notarized PDF. Check your connection and try again."
								)
							)
							return
						}
					} else {
						networkFailures = 0
					}
					if (Date.now() - startedAt >= PREFETCH_MAX_WAIT_MS) {
						stopWithError(e)
						return
					}
					const woken = await waitForRetry(retryMs)
					retryMs = woken ? PREFETCH_RETRY_MS : Math.min(retryMs * 2, PREFETCH_MAX_RETRY_MS)
				}
			}
		}

		void loadUntilReady()

		return () => {
			cancelled = true
			wakeRef.current?.()
			controller.abort()
		}
	}, [url, enabled, retryNonce])

	React.useEffect(() => {
		return () => {
			if (cachedBlobUrl) URL.revokeObjectURL(cachedBlobUrl)
		}
	}, [cachedBlobUrl])

	return { isReady, isLoading, error, cachedBlobUrl }
}
