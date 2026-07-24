/** Quanby Legal brand tokens for the platform operator (super admin) portal. */
export const QUANBY_BRAND = {
	name: "Quanby Legal",
	fullName: "Quanby Legal",
	logoSrc: "/LOGO.png",
	logoSrcDark: "/LOGO.png",
	logoSrc3dDark: "/LOGO.png",
	logoSrc3dLight: "/LOGO.png",
	logoAlt: "Quanby Legal",
	portalLabel: "Platform Ops",
} as const

export type PortalBrand =
	| typeof QUANBY_BRAND
	| typeof import("./landing-brand").LANDING_BRAND
	| typeof import("./pcmt-brand").PCMT_BRAND
