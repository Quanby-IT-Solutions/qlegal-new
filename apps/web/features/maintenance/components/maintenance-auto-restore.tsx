"use client"

import { useEffect } from "react"

import { env } from "@/env"

const POLL_INTERVAL_MS = 15_000

function statusUrl(): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	return `${base}/${version}/maintenance/status`
}

/**
 * Polls the public kill-switch status and hard-navigates home once maintenance
 * ends, so a rewritten `/dashboard` (etc.) recovers without a manual refresh.
 */
export function MaintenanceAutoRestore() {
	useEffect(() => {
		let cancelled = false
		let timer: ReturnType<typeof setTimeout> | undefined

		async function check() {
			try {
				const res = await fetch(statusUrl(), {
					headers: { accept: "application/json" },
					cache: "no-store",
					credentials: "include",
				})
				if (!res.ok || cancelled) return
				const data = (await res.json()) as { enabled?: boolean } | null
				if (cancelled) return
				if (data?.enabled !== true) {
					window.location.replace("/")
					return
				}
			} catch {
				// Keep polling; transient network errors should not bounce the user early.
			} finally {
				if (!cancelled) {
					timer = setTimeout(() => {
						void check()
					}, POLL_INTERVAL_MS)
				}
			}
		}

		timer = setTimeout(() => {
			void check()
		}, POLL_INTERVAL_MS)

		return () => {
			cancelled = true
			if (timer) clearTimeout(timer)
		}
	}, [])

	return null
}
