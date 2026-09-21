/** Frontend-only sample review helpers. No API or schema. */

export interface EnpSampleReview {
	id: string
	name: string
	initials: string
	rating: number
	body: string
	relativeTime: string
	sessionType: "REN" | "IEN" | "Hybrid"
}

export interface EnpSampleReviewSummary {
	average: number
	count: number
}

export interface EnpSampleRatingBucket {
	stars: 1 | 2 | 3 | 4 | 5
	count: number
	percent: number
}

const SAMPLE_REVIEWS: EnpSampleReview[] = [
	{
		id: "1",
		name: "Maria Santos",
		initials: "MS",
		rating: 5,
		body: "Smooth online notarization. Clear instructions and the session finished on time.",
		relativeTime: "2 days ago",
		sessionType: "REN",
	},
	{
		id: "2",
		name: "James Rivera",
		initials: "JR",
		rating: 5,
		body: "Professional and patient with document questions. Would book again.",
		relativeTime: "1 week ago",
		sessionType: "IEN",
	},
	{
		id: "3",
		name: "Ana Dela Cruz",
		initials: "AD",
		rating: 4,
		body: "Easy scheduling and secure video call. Slight wait at the start but overall great.",
		relativeTime: "2 weeks ago",
		sessionType: "REN",
	},
	{
		id: "4",
		name: "Carlo Mendoza",
		initials: "CM",
		rating: 5,
		body: "Clear attestation flow and very responsive in chat before the session.",
		relativeTime: "3 weeks ago",
		sessionType: "Hybrid",
	},
	{
		id: "5",
		name: "Patricia Gomez",
		initials: "PG",
		rating: 4,
		body: "Good experience overall. Documents were ready to download right after.",
		relativeTime: "1 month ago",
		sessionType: "IEN",
	},
	{
		id: "6",
		name: "Luis Navarro",
		initials: "LN",
		rating: 5,
		body: "Punctual and thorough identity check. Highly recommend for remote notarization.",
		relativeTime: "1 month ago",
		sessionType: "REN",
	},
	{
		id: "7",
		name: "Sofia Reyes",
		initials: "SR",
		rating: 3,
		body: "Session worked, but the wait before joining was longer than expected.",
		relativeTime: "5 weeks ago",
		sessionType: "REN",
	},
	{
		id: "8",
		name: "Mark Villanueva",
		initials: "MV",
		rating: 2,
		body: "Had trouble with the video setup. Documents were completed eventually.",
		relativeTime: "6 weeks ago",
		sessionType: "IEN",
	},
	{
		id: "9",
		name: "Elena Cruz",
		initials: "EC",
		rating: 1,
		body: "Had to reschedule twice and the session still started late.",
		relativeTime: "2 months ago",
		sessionType: "Hybrid",
	},
]

const PREVIEW_LIMIT = 3

export function getSampleEnpReviews(): EnpSampleReview[] {
	return SAMPLE_REVIEWS.map(review => ({ ...review }))
}

export function getSampleEnpReviewSummary(reviews = getSampleEnpReviews()): EnpSampleReviewSummary {
	if (reviews.length === 0) return { average: 0, count: 0 }
	const total = reviews.reduce((sum, review) => sum + review.rating, 0)
	const average = Math.round((total / reviews.length) * 10) / 10
	return { average, count: reviews.length }
}

/** Counts per star rating (5 → 1) for the summary bars. */
export function getSampleEnpRatingDistribution(
	reviews = getSampleEnpReviews()
): EnpSampleRatingBucket[] {
	const counts: Record<1 | 2 | 3 | 4 | 5, number> = {
		1: 0,
		2: 0,
		3: 0,
		4: 0,
		5: 0,
	}

	for (const review of reviews) {
		const stars = Math.min(5, Math.max(1, Math.round(review.rating))) as 1 | 2 | 3 | 4 | 5
		counts[stars] += 1
	}

	const total = reviews.length
	return ([5, 4, 3, 2, 1] as const).map(stars => {
		const count = counts[stars]
		const percent = total === 0 ? 0 : Math.round((count / total) * 100)
		return { stars, count, percent }
	})
}

export function getSamplePreviewReviews(
	reviews = getSampleEnpReviews(),
	limit = PREVIEW_LIMIT
): EnpSampleReview[] {
	return reviews.slice(0, Math.max(0, limit))
}

export type SampleRatingFilter = "all" | "3_below" | "4_up" | "5_only"

export function filterSampleReviewsByRating(
	reviews: EnpSampleReview[],
	filter: SampleRatingFilter
): EnpSampleReview[] {
	switch (filter) {
		case "all":
			return [...reviews]
		case "3_below":
			return reviews.filter(review => review.rating <= 3)
		case "4_up":
			return reviews.filter(review => review.rating >= 4)
		case "5_only":
			return reviews.filter(review => Math.round(review.rating) === 5)
		default:
			return [...reviews]
	}
}

export function filterSampleReviewsBySessionType(
	reviews: EnpSampleReview[],
	sessionType: EnpSampleReview["sessionType"] | "all"
): EnpSampleReview[] {
	if (sessionType === "all") return [...reviews]
	return reviews.filter(review => review.sessionType === sessionType)
}
