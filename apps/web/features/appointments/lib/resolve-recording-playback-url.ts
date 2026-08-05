import { env } from "@/env"

export type SignedFileDownloadPayload = {
	url: string
	expiresInSeconds: number
}

function apiFileUrl(fileObjectId: string): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/files/${encodeURIComponent(fileObjectId)}`
}

function isBrowserPlayableUrl(url: string): boolean {
	return /^https?:\/\//i.test(url)
}

/**
 * Resolve a short-lived signed URL for a file via the authenticated API.
 * Used for `<video src>` playback where cookies on cross-origin media requests are unreliable.
 * Falls back to a blob object URL (credentialed fetch) when storage returns a non-http signed URL
 * (local disk adapter).
 */
export async function resolveRecordingPlaybackUrl(fileObjectId: string): Promise<string> {
	const res = await fetch(`${apiFileUrl(fileObjectId)}?variant=signed`, {
		credentials: "include",
	})
	if (!res.ok) {
		throw new Error(`Could not resolve recording URL (${res.status})`)
	}
	const data = (await res.json()) as Partial<SignedFileDownloadPayload>
	const signed = typeof data.url === "string" ? data.url.trim() : ""
	if (signed && isBrowserPlayableUrl(signed)) {
		return signed
	}

	const fileRes = await fetch(apiFileUrl(fileObjectId), { credentials: "include" })
	if (!fileRes.ok) {
		throw new Error(`Could not download recording (${fileRes.status})`)
	}
	const blob = await fileRes.blob()
	const typed =
		blob.type && blob.type !== "application/octet-stream"
			? blob
			: new Blob([blob], { type: "video/mp4" })
	return URL.createObjectURL(typed)
}
