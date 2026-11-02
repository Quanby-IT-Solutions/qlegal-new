import { brand } from "@/core/brand/brand"
import { env } from "@/env"

/** Optional YouTube override for the landing demo. Leave empty to use Mux. */
export const YOUTUBE_DEMO_ID = ""

export const MUX_ACCENT = brand.palette.royal

/** Public Mux Playback ID (override with NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID). */
export const DEFAULT_MUX_PLAYBACK_ID = "NpUs9RSJq1ZTj15xY02eJnc6nc3nPhcpy02szIhcCYTzA"

export function resolveMuxPlaybackId(): string {
	return env.NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID?.trim() || DEFAULT_MUX_PLAYBACK_ID
}

export function resolveMuxPosterSrc(playbackId?: string): string {
	const id = playbackId ?? resolveMuxPlaybackId()
	return `https://image.mux.com/${id}/thumbnail.webp?width=1920&time=0`
}

export function resolveYoutubeDemoSrc(loop: boolean): string | null {
	if (!YOUTUBE_DEMO_ID) return null
	const loopParams = loop ? `&loop=1&playlist=${YOUTUBE_DEMO_ID}` : ""
	return `https://www.youtube.com/embed/${YOUTUBE_DEMO_ID}?rel=0&autoplay=1&mute=1${loopParams}&controls=0&modestbranding=1&playsinline=1`
}
