import { isMobileViewport } from "@/core/hooks/use-mobile"

/**
 * Phone-only error banners. Toasts are hidden below 768px, so an error that a toast alone
 * reported is shown here instead. `showMobileBanner` does nothing on desktop, where the toast
 * still appears. The banners render in `MobileBannerHost`.
 */
export interface MobileBannerAction {
	label: string
	/** Return false to keep the banner up (for example, the action could not complete). */
	onClick: () => boolean | void
}

export interface MobileBanner {
	/** A banner with the same id replaces the one already showing. */
	id: string
	title: string
	description?: string
	action?: MobileBannerAction
}

let banners: readonly MobileBanner[] = []
const listeners = new Set<() => void>()

function publish(next: readonly MobileBanner[]) {
	banners = next
	for (const listener of listeners) listener()
}

export function subscribeMobileBanners(listener: () => void): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export function getMobileBanners(): readonly MobileBanner[] {
	return banners
}

export function showMobileBanner(banner: MobileBanner): void {
	if (!isMobileViewport()) return
	const exists = banners.some(item => item.id === banner.id)
	publish(
		exists ? banners.map(item => (item.id === banner.id ? banner : item)) : [...banners, banner]
	)
}

export function dismissMobileBanner(id: string): void {
	if (!banners.some(item => item.id === id)) return
	publish(banners.filter(item => item.id !== id))
}

export const POPUP_BLOCKED_BANNER_ID = "popup-blocked"

/**
 * A blocked pop-up on a phone. "Open" runs `open` from a tap, which browsers allow even when the
 * original call (made after an await) was blocked. `open` returns false if it is blocked again.
 */
export function showPopupBlockedBanner(open: () => boolean | void): void {
	showMobileBanner({
		id: POPUP_BLOCKED_BANNER_ID,
		title: "Pop-up blocked",
		action: { label: "Open", onClick: open },
	})
}
