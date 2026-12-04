import Image from "next/image"

/**
 * JuanNotario website artwork, served from `public/juannotaryo/` (copied from the approved
 * prototype's assets). Sizes are the files' own pixels; CSS sets the drawn size.
 */
const ASSETS = {
	logo: { src: "/juannotaryo/juannotaryo-logo-clean.png", width: 595, height: 154 },
	mark: { src: "/juannotaryo/juannotaryo-mark.png", width: 120, height: 147 },
	juanpay: { src: "/juannotaryo/juanpay-logo-clean.png", width: 299, height: 311 },
	notarioph: { src: "/juannotaryo/notarioph-quanbylegal-new-clean.png", width: 334, height: 301 },
} as const

export const JUANNOTARYO_LOGO_ALT = "JuanNotaryo — Notary services for every Juan"
export const JUANPAY_ALT = "JuanPay"
export const NOTARIOPH_ALT = "NotarioPH — Operated by Quanby Legal"

export function JnImage({
	asset,
	alt,
	className,
	priority = false,
}: {
	asset: keyof typeof ASSETS
	alt: string
	className?: string
	priority?: boolean
}) {
	const { src, width, height } = ASSETS[asset]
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
