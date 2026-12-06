"use client"

import Image from "next/image"

import type { ChannelBrand } from "../lib/channel-brand"
import { useChannelBrand } from "./channel-brand-context"

/**
 * Partner-site artwork, from the brand in context (JuanNotaryo by default, served from
 * `public/juannotaryo/`; PRC from `public/prc/`, DFA from `public/dfa/`). Sizes are the files' own pixels; CSS
 * sets the drawn size.
 */
export const JUANNOTARYO_LOGO_ALT = "JuanNotaryo — Notary services for every Juan"
export const JUANPAY_ALT = "JuanPay"
export const NOTARIOPH_ALT = "NotarioPH — Operated by Quanby Legal"

export function JnImage({
	asset,
	alt,
	className,
	priority = false,
}: {
	asset: keyof ChannelBrand["assets"]
	alt: string
	className?: string
	priority?: boolean
}) {
	const { src, width, height } = useChannelBrand().assets[asset]
	return (
		<Image
			src={src}
			width={width}
			height={height}
			alt={alt}
			className={className}
			priority={priority}
			// Logos are tiny PNGs already sized for the page; skip the optimizer round-trip.
			unoptimized
		/>
	)
}
