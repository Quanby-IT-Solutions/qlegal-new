import type { BrandId } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

/**
 * The artwork each front door is drawn with (`SET-3`).
 *
 * The copy sweep gave both doors their own name; the images stayed NotarioPH's, so the
 * QLegal deployment said "Quanby Legal" under the white label's lockup — in the browser
 * tab, the sidebar, the sign-in page and every PDF it exports. Paths were hard-coded at
 * sixteen call sites, which is why nobody noticed.
 *
 * **Every brand must fill in every slot.** A missing variant is not an option here: the
 * type makes the gap visible at the one place it can be filled deliberately, instead of
 * each component inventing its own fallback.
 */
export type BrandAssets = {
	/** Square mark: favicon, collapsed rail, notifications, anything smaller than a lockup. */
	icon: string
	/** Horizontal lockup for light surfaces: the brand's own colours on transparency. */
	wordmark: string
	/** The same lockup for dark surfaces, where the colours would be a knockout to white. */
	wordmarkOnDark: string
	/** Landing nav lockup, trimmed tighter than [wordmark]. */
	header: string
	headerOnDark: string
	/**
	 * How much of the header canvas to show.
	 *
	 * The NotarioPH header asset is a 666×375 canvas with the lockup floating in the middle;
	 * nav rows need it flush, so the component crops the padding away. An asset with no
	 * padding sets `visible: 1` and nothing is cropped.
	 */
	headerCrop: {
		/** Height ÷ width of the asset's canvas. */
		aspect: number
		/** How much of that canvas height the lockup actually occupies. */
		visible: number
		/** Nudge for the dark variant, which sits higher in its canvas than the light one. */
		darkOffset: number
		/**
		 * Width multiplier, so lockups of different proportions occupy the same slot.
		 *
		 * The nav reserves a box; an asset that fills its canvas edge to edge draws a
		 * visibly larger lockup there than one floating in padding, and runs into the first
		 * nav item.
		 */
		scale: number
	}
	/** Sidebar lockup — wider and shorter than the landing one. */
	sidebar: string
	sidebarOnDark: string
	/** Stacked square lockup: the hero orbit, link previews, structured data. */
	primary: string
	primaryOnDark: string
	/** Apple touch icon, 180×180. */
	appleTouchIcon: string
	/** `.ico` for the browser tab. */
	favicon: string
}

const NOTARIOPH_ASSETS: BrandAssets = {
	icon: "/notarioph-icon.png?v=primary-22",
	// The file names read backwards: `-light` is the navy lockup *for* light surfaces, and
	// `notarioph-logo` is the white knockout. Named by surface here so a call site cannot
	// get it wrong — one already had, putting the white wordmark on a white page.
	wordmark: "/notarioph-logo-light.png?v=19",
	wordmarkOnDark: "/notarioph-logo.png?v=19",
	header: "/notarioph-logo-header.png?v=2",
	headerOnDark: "/notarioph-logo-header-dark.png?v=2",
	headerCrop: { aspect: 375 / 666, visible: 0.65, darkOffset: 0.05, scale: 1 },
	sidebar: "/notarioph-logo-sidebar.png?v=3",
	sidebarOnDark: "/notarioph-logo-sidebar-dark.png?v=3",
	primary: "/notarioph-primary-quanby-wordmark.png",
	primaryOnDark: "/notarioph-primary-quanby-wordmark.png",
	appleTouchIcon: "/apple-touch-icon.png?v=primary-22",
	favicon: "/favicon.ico?v=primary-22",
}

/**
 * Quanby Legal ships two files: a 1024² mark and an 821×304 lockup, both on transparency.
 *
 * **One lockup serves both surfaces.** There is no white-knockout variant, and inventing
 * one would be drawing a logo rather than using it — on the dark theme "QUANBY" sits in
 * its own deep purple and reads dimmer than it should. The mark carries the small sizes,
 * where it is the stronger half anyway. Ask the brand owner for a light lockup and this is
 * the one line that changes.
 */
const QLEGAL_ASSETS: BrandAssets = {
	icon: "/qlegal-mark.png",
	wordmark: "/qlegal_long.png",
	wordmarkOnDark: "/qlegal_long.png",
	header: "/qlegal_long.png",
	headerOnDark: "/qlegal_long.png",
	// No padding to trim: the lockup fills its canvas, so it is drawn smaller to sit in the
	// same nav slot as the white label's.
	headerCrop: { aspect: 304 / 821, visible: 1, darkOffset: 0, scale: 0.8 },
	sidebar: "/qlegal_long.png",
	sidebarOnDark: "/qlegal_long.png",
	primary: "/qlegal-mark.png",
	primaryOnDark: "/qlegal-mark.png",
	appleTouchIcon: "/qlegal-mark.png",
	favicon: "/qlegal-mark.png",
}

export const BRAND_ASSETS: Record<BrandId, BrandAssets> = {
	notarioph: NOTARIOPH_ASSETS,
	qlegal: QLEGAL_ASSETS,
}

/** The artwork for the brand this build serves. */
export const brandAssets: BrandAssets = BRAND_ASSETS[brand.id]
