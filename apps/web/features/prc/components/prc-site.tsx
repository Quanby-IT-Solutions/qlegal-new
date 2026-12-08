"use client"

import "../styles/prc.css"

import { ChannelSite } from "@/features/juannotaryo/components/channel-site"

import { PRC_BRAND } from "../lib/prc-brand"

/**
 * The PRC Notaryo website (route `/prc`, what the PRC QR opens): the same screens as the
 * JuanNotaryo site, in the PRC seal colours. Sign-ups here are tagged `prc`.
 */
export function PrcSite() {
	return <ChannelSite brand={PRC_BRAND} />
}
