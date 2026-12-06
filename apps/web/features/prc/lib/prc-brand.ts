import { NOTARIOPH_ASSET, type ChannelBrand } from "@/features/juannotaryo/lib/channel-brand"
import { PRC_SIGNUP_CHANNEL } from "@/features/juannotaryo/lib/juannotaryo-signup"

/**
 * The PRC website (`/prc`, the PRC QR): the JuanNotaryo site's screens and flow, with the
 * Professional Regulation Commission seal and colours. Artwork is served from `public/prc/`
 * (the seal cropped from the PRC logo; the wordmark built from it). Sign-ups here are tagged
 * `prc`. The site credits only NotarioPH; there is no partnership claim with the PRC.
 */
export const PRC_BRAND: ChannelBrand = {
	signupChannel: PRC_SIGNUP_CHANNEL,
	rootClassName: "prc-site",
	name: "PRC",
	nameLead: "PRC",
	nameAccent: "",
	tagline: "Notary services for every professional",
	logoAlt: "PRC — Notary services for every professional",
	partnerName: "NotarioPH",
	partnerAlt: "NotarioPH — Operated by Quanby Legal",
	partnerKicker: "Powered by",
	partnerSub: "Operated by Quanby Legal",
	notariophOnly: true,
	firstNameExample: "Juan",
	assets: {
		logo: { src: "/prc/prc-logo-clean.png", width: 1147, height: 308 },
		mark: { src: "/prc/prc-mark.png", width: 160, height: 160 },
		partner: { src: "/prc/prc-seal.png", width: 400, height: 400 },
		notarioph: NOTARIOPH_ASSET,
	},
}
