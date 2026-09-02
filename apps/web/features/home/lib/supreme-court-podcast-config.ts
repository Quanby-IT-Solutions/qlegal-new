export const SUPREME_COURT_PODCAST_VIDEO_ID = "SsBvWuvx8lk"

export const SUPREME_COURT_PODCAST = {
	youtubeId: SUPREME_COURT_PODCAST_VIDEO_ID,
	watchUrl: `https://www.youtube.com/watch?v=${SUPREME_COURT_PODCAST_VIDEO_ID}`,
	episodeTitle: "EPISODE 131: eNotarization: Modernizing Notarial Services",
	channelName: "Supreme Court Ph Podcast",
	channelUrl: "https://www.youtube.com/@supremecourtph",
} as const

export function supremeCourtPodcastThumbnailUrl(
	videoId: string = SUPREME_COURT_PODCAST_VIDEO_ID
): string {
	return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
}

export function supremeCourtPodcastEmbedUrl(
	videoId: string = SUPREME_COURT_PODCAST_VIDEO_ID,
	options?: { autoplay?: boolean }
): string {
	const params = new URLSearchParams({
		rel: "0",
		modestbranding: "1",
		playsinline: "1",
	})
	if (options?.autoplay) params.set("autoplay", "1")
	return `https://www.youtube.com/embed/${videoId}?${params.toString()}`
}
