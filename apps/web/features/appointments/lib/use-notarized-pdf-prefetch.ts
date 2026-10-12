"use client"

import * as React from "react"

import { fetchNotarizedPdfBlob } from "@/features/appointments/lib/open-notarized-pdf"

const PREFETCH_RETRY_MS = 3_000

/**
 * Background-fetch the sealed notarized PDF so View/Download stay disabled until
 * bytes are actually available (DocOnChain may report "complete" before the vault PDF is ready).
 */
export function useNotarizedPdfPrefetch(url: string, enabled: boolean) {
	const [cachedBlobUrl, setCachedBlobUrl] = React.useState<string | null>(null)
	const [isReady, setIsReady] = React.useState(false)
	const [isLoading, setIsLoading] = React.useState(false)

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

		async function loadUntilReady(): Promise<void> {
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
					await new Promise(resolve => window.setTimeout(resolve, PREFETCH_RETRY_MS))
				}
			}
		}

		void loadUntilReady()

		return () => {
			cancelled = true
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
