import {
	SUPREME_COURT_PODCAST_VIDEO_ID,
	supremeCourtPodcastEmbedUrl,
	supremeCourtPodcastThumbnailUrl,
} from "./supreme-court-podcast-config"

describe("supremeCourtPodcastConfig", () => {
	it("builds thumbnail and embed URLs for the landing podcast", () => {
		expect(supremeCourtPodcastThumbnailUrl()).toBe(
			`https://i.ytimg.com/vi/${SUPREME_COURT_PODCAST_VIDEO_ID}/hqdefault.jpg`
		)
		expect(supremeCourtPodcastEmbedUrl()).toContain(
			`https://www.youtube.com/embed/${SUPREME_COURT_PODCAST_VIDEO_ID}`
		)
		expect(
			supremeCourtPodcastEmbedUrl(SUPREME_COURT_PODCAST_VIDEO_ID, { autoplay: true })
		).toContain("autoplay=1")
	})
})
