/** Gorriceta white-label brand tokens for the public landing page. */
export const LANDING_BRAND = {
	name: "Gorriceta",
	fullName: "Gorriceta Africa Cauton & Saavedra",
	/** White wordmark (transparent) for dark navy UI — cache-bust when asset updates */
	logoSrc: "/gorriceta-logo.png?v=4",
	/** Dark wordmark for light surfaces */
	logoSrcDark: "/gorriceta-logo-dark.png?v=4",
	/** 3D monogram — charcoal (fallback / classic light accents) */
	logoSrc3dDark: "/gorriceta-monogram-3d-dark.png?v=1",
	/** 3D monogram — white (use in dark / navy mode) */
	logoSrc3dLight: "/gorriceta-monogram-3d-light.png?v=4",
	/** 3D monogram — metallic gold (use on light auth / light surfaces) */
	logoSrc3dGold: "/gorriceta-monogram-3d-gold.png?v=2",
	logoAlt: "Gorriceta Africa Cauton & Saavedra",
	colors: {
		/** Deep ink — wordmark / text contrast on light surfaces */
		navy: "#0c1b2a",
		navySoft: "#111d2e",
		/** Mid navy — light-mode portal CTAs / badges (visibly lighter than deep navy) */
		accentBlue: "#3d6bb5",
		accentBlueSoft: "#5a82c4",
		accentBlueDeep: "#183465",
		charcoal: "#2b2b2b",
		gold: "#c5a059",
		white: "#ffffff",
		mist: "#c8d0dc",
	},
} as const
