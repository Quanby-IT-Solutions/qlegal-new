"use client"

import * as React from "react"

import { JUANNOTARYO_BRAND, type ChannelBrand } from "../lib/channel-brand"

/** Defaults to JuanNotaryo so the site's pieces render as before when used on their own. */
const ChannelBrandContext = React.createContext<ChannelBrand>(JUANNOTARYO_BRAND)

export function ChannelBrandProvider({
	brand,
	children,
}: {
	brand: ChannelBrand
	children: React.ReactNode
}) {
	return <ChannelBrandContext.Provider value={brand}>{children}</ChannelBrandContext.Provider>
}

/** The partner site being rendered (JuanNotaryo, PRC Notaryo). */
export function useChannelBrand(): ChannelBrand {
	return React.useContext(ChannelBrandContext)
}
