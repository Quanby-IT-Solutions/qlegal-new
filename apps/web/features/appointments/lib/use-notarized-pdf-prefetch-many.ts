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

export type NotarizedPdfPrefetchManyItem = {
	id: string
	url: string
	enabled: boolean
}

export type NotarizedPdfPrefetchManyStatus = {
	isReady: boolean
	isLoading: boolean
	error: string | null
}

/**
 * Prefetch several sealed notarized PDFs (one effect) so End Session can wait until
 * each instrument is actually viewable without mounting the Documents tab.
 */
export function useNotarizedPdfPrefetchMany(
	items: NotarizedPdfPrefetchManyItem[],
	wakeKey?: unknown
): Record<string, NotarizedPdfPrefetchManyStatus> {
	const [statusById, setStatusById] = React.useState<Record<string, NotarizedPdfPrefetchManyStatus>>(
		{}
	)
	const wakeRef = React.useRef<(() => void) | null>(null)
	const [retryNonce, setRetryNonce] = React.useState(0)

	const itemsKey = items
		.map(item => `${item.id}:${item.enabled ? "1" : "0"}:${item.url}`)
		.join("|")

	React.useEffect(() => {
		if (wakeRef.current) {
			wakeRef.current()
		} else {
			setRetryNonce(n => n + 1)
		}
	}, [wakeKey])

	React.useEffect(() => {
		const active = items.filter(item => item.enabled && item.url.trim())
		if (active.length === 0) {
			setStatusById({})
			return
		}

		let cancelled = false
		const controllers = new Map<string, AbortController>()

		setStatusById(prev => {
			const next: Record<string, NotarizedPdfPrefetchManyStatus> = {}
			for (const item of active) {
				next[item.id] = prev[item.id]?.isReady
					? prev[item.id]!
					: { isReady: false, isLoading: true, error: null }
			}
			return next
		})

		function setOne(id: string, patch: Partial<NotarizedPdfPrefetchManyStatus>) {
			setStatusById(prev => {
				const current = prev[id] ?? { isReady: false, isLoading: false, error: null }
				return { ...prev, [id]: { ...current, ...patch } }
			})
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

		async function loadOne(item: NotarizedPdfPrefetchManyItem): Promise<void> {
			const controller = new AbortController()
			controllers.set(item.id, controller)
			let retryMs = PREFETCH_RETRY_MS
			let networkFailures = 0
			const startedAt = Date.now()

			while (!cancelled) {
				try {
					await fetchNotarizedPdfBlob(item.url, {
						signal: controller.signal,
						maxAttempts: 1,
						skipFailureCooldown: true,
					})
					if (cancelled) return
					setOne(item.id, { isReady: true, isLoading: false, error: null })
					return
				} catch (e) {
					if (cancelled || (e instanceof DOMException && e.name === "AbortError")) return
					if (!isNotarizedPdfNotReadyError(e)) {
						const message =
							e instanceof Error && e.message
								? e.message
								: "Could not load the notarized PDF."
						setOne(item.id, { isReady: false, isLoading: false, error: message })
						return
					}
					if (e instanceof TypeError) {
						networkFailures += 1
						if (networkFailures >= PREFETCH_MAX_NETWORK_FAILURES) {
							setOne(item.id, {
								isReady: false,
								isLoading: false,
								error:
									"Could not reach the server to load the notarized PDF. Check your connection and try again.",
							})
							return
						}
					} else {
						networkFailures = 0
					}
					if (Date.now() - startedAt >= PREFETCH_MAX_WAIT_MS) {
						const message =
							e instanceof Error && e.message
								? e.message
								: "Could not load the notarized PDF."
						setOne(item.id, { isReady: false, isLoading: false, error: message })
						return
					}
					const woken = await waitForRetry(retryMs)
					retryMs = woken ? PREFETCH_RETRY_MS : Math.min(retryMs * 2, PREFETCH_MAX_RETRY_MS)
				}
			}
		}

		for (const item of active) {
			void loadOne(item)
		}

		return () => {
			cancelled = true
			wakeRef.current?.()
			for (const controller of controllers.values()) {
				controller.abort()
			}
		}
		// itemsKey captures id/url/enabled; retryNonce forces restart after hard stop.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional stable key
	}, [itemsKey, retryNonce])

	return statusById
}
