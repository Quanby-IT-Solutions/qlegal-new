import { NOTARIOPH_ASSET, type ChannelBrand } from "@/features/juannotaryo/lib/channel-brand"
import { PRC_SIGNUP_CHANNEL } from "@/features/juannotaryo/lib/juannotaryo-signup"

/**
 * The PRC Notaryo website (`/prc`, the PRC QR): the JuanNotaryo site's screens and flow, with the
 * Professional Regulation Commission seal and colours. Artwork is served from `public/prc/`
 * (the seal cropped from the PRC logo; the wordmark built from it).
 */
export const PRC_BRAND: ChannelBrand = {
	signupChannel: PRC_SIGNUP_CHANNEL,
	rootClassName: "prc-site",
	name: "PRC Notaryo",
	nameLead: "PRC ",
	nameAccent: "Notaryo",
	tagline: "Notary services for every professional",
	logoAlt: "PRC Notaryo — Notary services for every professional",
	partnerName: "PRC",
	partnerAlt: "Professional Regulation Commission, Republic of the Philippines",
	partnerKicker: "In partnership with",
	partnerSub: "Trusted partners behind every PRC Notaryo session.",
	firstNameExample: "Juan",
	assets: {
		logo: { src: "/prc/prc-logo-clean.png", width: 1273, height: 308 },
		mark: { src: "/prc/prc-mark.png", width: 160, height: 160 },
		partner: { src: "/prc/prc-seal.png", width: 400, height: 400 },
		notarioph: NOTARIOPH_ASSET,
	},
}
