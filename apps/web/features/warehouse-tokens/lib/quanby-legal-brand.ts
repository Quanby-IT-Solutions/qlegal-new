import { brand } from "@/core/brand/brand"

/** Quanby Legal brand tokens for the Token Warehouse operator console only. */
export const QUANBY_LEGAL_BRAND = {
	name: brand.operator,
	logoAlt: brand.operator,
	logoSrc: "/partners/quanby-legal-logo.png",
	siteUrl: "https://quanbylegal.com",
	portalLabel: "Token Warehouse",
	colors: {
		deep: "#2a0142",
		navy: "#4a0173",
		primary: "#8b30ec",
		accent: "#d91f8c",
		gold: "#d7ad4b",
		canvas: "#f7f4fb",
		ink: "#13091f",
		white: "#ffffff",
		muted: "#5d536b",
		border: "#e8e1f0",
	},
} as const
