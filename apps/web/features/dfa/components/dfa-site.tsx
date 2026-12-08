"use client"

import "../styles/dfa.css"

import { ChannelSite } from "@/features/juannotaryo/components/channel-site"

import { DFA_BRAND } from "../lib/dfa-brand"

/**
 * The DFA Notaryo website (route `/dfa`, what the DFA QR opens): the same screens as the
 * JuanNotaryo site, in the DFA seal colours. Sign-ups here are tagged `dfa`.
 */
export function DfaSite() {
	return <ChannelSite brand={DFA_BRAND} />
}
