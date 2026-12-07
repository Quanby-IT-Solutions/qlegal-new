import { NOTARIOPH_ASSET, type ChannelBrand } from "@/features/juannotaryo/lib/channel-brand"
import { DFA_SIGNUP_CHANNEL } from "@/features/juannotaryo/lib/juannotaryo-signup"

/**
 * The DFA website (`/dfa`, the DFA QR): the JuanNotaryo site's screens and flow, with the
 * Department of Foreign Affairs seal and colours. Artwork is served from `public/dfa/` (the
 * circular seal cropped from the DFA logo; the wordmark built from it). Sign-ups here are tagged
 * `dfa`. The site credits only NotarioPH; there is no partnership claim with the DFA.
 */
export const DFA_BRAND: ChannelBrand = {
	signupChannel: DFA_SIGNUP_CHANNEL,
	rootClassName: "dfa-site",
	name: "DFA",
	nameLead: "DFA",
	nameAccent: "",
	tagline: "Notary services for Filipinos here and abroad",
	logoAlt: "DFA — Notary services for Filipinos here and abroad",
	partnerName: "NotarioPH",
	partnerAlt: "NotarioPH — Operated by Quanby Legal",
	partnerKicker: "Powered by",
	partnerSub: "Operated by Quanby Legal",
	notariophOnly: true,
	firstNameExample: "Juan",
	assets: {
		logo: { src: "/dfa/dfa-logo-clean.png", width: 1283, height: 308 },
		mark: { src: "/dfa/dfa-mark.png", width: 160, height: 160 },
		partner: { src: "/dfa/dfa-seal.png", width: 400, height: 400 },
		notarioph: NOTARIOPH_ASSET,
	},
}
