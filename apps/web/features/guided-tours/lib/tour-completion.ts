const STORAGE_PREFIX = "qlegal-guided-tour:"

export function hasCompletedTour(tourId: string): boolean {
	if (typeof window === "undefined") return false
	return localStorage.getItem(`${STORAGE_PREFIX}${tourId}`) === "1"
}

export function markTourCompleted(tourId: string): void {
	if (typeof window === "undefined") return
	localStorage.setItem(`${STORAGE_PREFIX}${tourId}`, "1")
}

export function resetTourCompletion(tourId: string): void {
	if (typeof window === "undefined") return
	localStorage.removeItem(`${STORAGE_PREFIX}${tourId}`)
}
