"use client"

import "../styles/juannotaryo.css"

import { JUANNOTARYO_BRAND } from "../lib/channel-brand"
import { ChannelSite } from "./channel-site"

export { juanNotaryoHash, parseJuanNotaryoHash } from "./channel-site"

/**
 * The JuanNotario website (route `/juannotaryo`, what the JuanPay QR opens). The screens are the
 * shared partner site ({@link ChannelSite}) with the JuanNotaryo brand and stylesheet.
 */
export function JuanNotaryoSite() {
	return <ChannelSite brand={JUANNOTARYO_BRAND} />
}
