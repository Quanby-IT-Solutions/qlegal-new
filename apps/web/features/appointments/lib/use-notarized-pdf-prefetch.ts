"use client"

import * as React from "react"

import { fetchNotarizedPdfBlob } from "@/features/appointments/lib/open-notarized-pdf"

const PREFETCH_RETRY_MS = 3_000
const PREFETCH_MAX_RETRY_MS = 30_000

/**
 * Background-fetch the sealed notarized PDF so View/Download stay disabled until
 * bytes are actually available (DocOnChain may report "complete" before the vault PDF is ready).
 * Changing `wakeKey` (e.g. after a signing-updated socket event) skips the current retry wait.
 */
export function useNotarizedPdfPrefetch(url: string, enabled: boolean, wakeKey?: unknown) {
	const [cachedBlobUrl, setCachedBlobUrl] = React.useState<string | null>(null)
	const [isReady, setIsReady] = React.useState(false)
	const [isLoading, setIsLoading] = React.useState(false)
	const wakeRef = React.useRef<(() => void) | null>(null)

	React.useEffect(() => {
		wakeRef.current?.()
	}, [wakeKey])

	React.useEffect(() => {
		if (!enabled || !url.trim()) {
			setIsReady(false)
			setIsLoading(false)
			return
		}

		let cancelled = false
		const controller = new AbortController()
		setIsLoading(true)
		setIsReady(false)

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
			while (!cancelled) {
				try {
					const blob = await fetchNotarizedPdfBlob(url, { signal: controller.signal })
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
	}, [url, enabled])

	React.useEffect(() => {
		return () => {
			if (cachedBlobUrl) URL.revokeObjectURL(cachedBlobUrl)
		}
	}, [cachedBlobUrl])

	return { isReady, isLoading, cachedBlobUrl }
}
