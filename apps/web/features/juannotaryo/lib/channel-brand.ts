import { JUANNOTARYO_SIGNUP_CHANNEL, type SignupChannel } from "./juannotaryo-signup"

/** One image file under `public/`, with its own pixel size (CSS sets the drawn size). */
export type ChannelBrandAsset = { src: string; width: number; height: number }

/**
 * Everything that differs between the partner QR websites (JuanNotaryo, PRC, DFA). The
 * layout, screens, motion and auth flow are shared; each site supplies its name, copy, artwork,
 * the root class its stylesheet is scoped to, and the signup channel its sign-ups are tagged with.
 */
export type ChannelBrand = {
	/** Sent with the sign-up; the server stores it on the new account (`users.signup_channel`). */
	signupChannel: SignupChannel
	/** Root class the site's own stylesheet is scoped to (`jn-site`, `prc-site`). */
	rootClassName: string
	/** Display name, e.g. "JuanNotaryo". Always `nameLead` + `nameAccent`. */
	name: string
	/** First part of the two-tone name (blue), e.g. "Juan". The whole name when there is no accent. */
	nameLead: string
	/** Second part of the two-tone name (gold), e.g. "Notaryo". Empty for PRC and DFA. */
	nameAccent: string
	/** e.g. "Notary services for every Juan". */
	tagline: string
	logoAlt: string
	/** The partner shown beside NotarioPH ("JuanPay"). Unused when {@link notariophOnly} is set. */
	partnerName: string
	partnerAlt: string
	/** Words before the partner names, e.g. "Powered by". */
	partnerKicker: string
	/** Line under the desktop partner band. */
	partnerSub: string
	/**
	 * When true, the site credits only NotarioPH ("Powered by NotarioPH, operated by Quanby Legal")
	 * and hides the named-partner logo. JuanNotaryo leaves this off so it still shows
	 * "Powered by JuanPay and NotarioPH".
	 */
	notariophOnly?: boolean
	/** Example first name in the sign-up form. */
	firstNameExample: string
	assets: {
		/** Wide wordmark (nav, hero card, list bar, auth panel). */
		logo: ChannelBrandAsset
		/** Small square mark (sign-in pill, card badge, auth seal). */
		mark: ChannelBrandAsset
		/** The partner's logo (beside NotarioPH). */
		partner: ChannelBrandAsset
		notarioph: ChannelBrandAsset
	}
}

export const NOTARIOPH_ASSET: ChannelBrandAsset = {
	src: "/juannotaryo/notarioph-quanbylegal-new-clean.png",
	width: 334,
	height: 301,
}

/** The JuanNotario website (`/juannotaryo`, the JuanPay QR). */
export const JUANNOTARYO_BRAND: ChannelBrand = {
	signupChannel: JUANNOTARYO_SIGNUP_CHANNEL,
	rootClassName: "jn-site",
	name: "JuanNotaryo",
	nameLead: "Juan",
	nameAccent: "Notaryo",
	tagline: "Notary services for every Juan",
	logoAlt: "JuanNotaryo — Notary services for every Juan",
	partnerName: "JuanPay",
	partnerAlt: "JuanPay",
	partnerKicker: "Powered by",
	partnerSub: "Trusted partners behind every JuanNotaryo session.",
	firstNameExample: "Juan",
	assets: {
		logo: { src: "/juannotaryo/juannotaryo-logo-clean.png", width: 595, height: 154 },
		mark: { src: "/juannotaryo/juannotaryo-mark.png", width: 120, height: 147 },
		partner: { src: "/juannotaryo/juanpay-logo-clean.png", width: 299, height: 311 },
		notarioph: NOTARIOPH_ASSET,
	},
}
