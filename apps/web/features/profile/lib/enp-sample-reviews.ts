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

export function getSamplePreviewReviews(
	reviews = getSampleEnpReviews(),
	limit = PREVIEW_LIMIT
): EnpSampleReview[] {
	return reviews.slice(0, Math.max(0, limit))
}

export function filterSampleReviewsByRating(
	reviews: EnpSampleReview[],
	minRating: number
): EnpSampleReview[] {
	return reviews.filter(review => review.rating >= minRating)
}

export function filterSampleReviewsBySessionType(
	reviews: EnpSampleReview[],
	sessionType: EnpSampleReview["sessionType"] | "all"
): EnpSampleReview[] {
	if (sessionType === "all") return [...reviews]
	return reviews.filter(review => review.sessionType === sessionType)
}
