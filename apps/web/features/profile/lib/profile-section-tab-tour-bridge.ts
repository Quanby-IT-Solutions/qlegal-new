import type { ProfileTabId } from "./profile-tabs"

type ProfileSectionTabTourHandler = (tab: ProfileTabId) => void

let handler: ProfileSectionTabTourHandler | null = null

export function registerProfileSectionTabTourHandler(next: ProfileSectionTabTourHandler) {
	handler = next
	return () => {
		if (handler === next) handler = null
	}
}

export function syncProfileSectionTabForTour(tab: ProfileTabId) {
	handler?.(tab)
}
