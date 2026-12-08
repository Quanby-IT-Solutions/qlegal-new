import { NOTARIOPH_ASSET, type ChannelBrand } from "@/features/juannotaryo/lib/channel-brand"
import { DFA_SIGNUP_CHANNEL } from "@/features/juannotaryo/lib/juannotaryo-signup"

/**
 * The DFA Notaryo website (`/dfa`, the DFA QR): the JuanNotaryo site's screens and flow, with the
 * Department of Foreign Affairs seal and colours. Artwork is served from `public/dfa/` (the
 * circular seal cropped from the DFA logo; the wordmark built from it).
 */
export const DFA_BRAND: ChannelBrand = {
	signupChannel: DFA_SIGNUP_CHANNEL,
	rootClassName: "dfa-site",
	name: "DFA Notaryo",
	nameLead: "DFA ",
	nameAccent: "Notaryo",
	tagline: "Notary services for Filipinos here and abroad",
	logoAlt: "DFA Notaryo — Notary services for Filipinos here and abroad",
	partnerName: "DFA",
	partnerAlt: "Department of Foreign Affairs, Philippines",
	partnerKicker: "In partnership with",
	partnerSub: "Trusted partners behind every DFA Notaryo session.",
	firstNameExample: "Juan",
	assets: {
		logo: { src: "/dfa/dfa-logo-clean.png", width: 1272, height: 308 },
		mark: { src: "/dfa/dfa-mark.png", width: 160, height: 160 },
		partner: { src: "/dfa/dfa-seal.png", width: 400, height: 400 },
		notarioph: NOTARIOPH_ASSET,
	},
}
