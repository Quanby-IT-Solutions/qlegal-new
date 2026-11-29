"use client"

import * as React from "react"

import { env } from "@/env"

/**
 * T-013: one authenticated fetch per QChat file. The bubble thumbnail, a reply quote of the same
 * message and the lightbox all share it. Failures are not cached, so a retry fetches again.
 */
const blobCache = new Map<string, Promise<Blob>>()

export function fetchDmFileBlob(fileObjectId: string): Promise<Blob> {
	const cached = blobCache.get(fileObjectId)
	if (cached) return cached
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const pending = fetch(`${base}/v1/files/${encodeURIComponent(fileObjectId)}`, {
		credentials: "include",
	}).then(res => {
		if (!res.ok) throw new Error(`Could not load attachment (${res.status})`)
		return res.blob()
	})
	blobCache.set(fileObjectId, pending)
	pending.catch(() => blobCache.delete(fileObjectId))
	return pending
}

/** Test hook: forget every cached file. */
export function clearDmFileBlobCache(): void {
	blobCache.clear()
}

export type DmFileBlobState =
	| { status: "idle" | "loading" | "error"; blob: null; url: null }
	| { status: "ready"; blob: Blob; url: string | null }

const IDLE: DmFileBlobState = { status: "idle", blob: null, url: null }

/**
 * The file's bytes and, when `withObjectUrl`, an object URL this component owns (revoked on
 * unmount or when the file changes).
 */
export function useDmFileBlob(
	fileObjectId: string | null,
	opts: { enabled?: boolean; withObjectUrl?: boolean } = {}
): DmFileBlobState {
	const enabled = opts.enabled ?? true
	const withObjectUrl = opts.withObjectUrl ?? true
	const [state, setState] = React.useState<DmFileBlobState>(IDLE)

	React.useEffect(() => {
		if (!fileObjectId || !enabled) {
			setState(IDLE)
			return
		}
		let cancelled = false
		let objectUrl: string | null = null
		setState({ status: "loading", blob: null, url: null })
		fetchDmFileBlob(fileObjectId)
			.then(blob => {
				if (cancelled) return
				if (withObjectUrl && typeof URL.createObjectURL === "function") {
					objectUrl = URL.createObjectURL(blob)
				}
				setState({ status: "ready", blob, url: objectUrl })
			})
			.catch(() => {
				if (!cancelled) setState({ status: "error", blob: null, url: null })
			})
		return () => {
			cancelled = true
			if (objectUrl) URL.revokeObjectURL(objectUrl)
		}
	}, [enabled, fileObjectId, withObjectUrl])

	return state
}

/** Saves a blob under `fileName` through a temporary `<a download>`, then revokes the URL. */
export function saveDmBlob(blob: Blob, fileName: string): void {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = fileName
	anchor.rel = "noopener"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	URL.revokeObjectURL(url)
}

export function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	)
}
