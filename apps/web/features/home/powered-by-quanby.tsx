import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

const QUANBY_SITE = "https://quanbylegal.com"

/**
 * “Powered by QLegal” attribution with company mark and ENF accreditation.
 */
export function PoweredByQuanby({
	className,
	tone = "muted",
}: {
	className?: string
	/** `muted` for light cards; `onDark` for navy / gradient surfaces */
	tone?: "muted" | "onDark"
}) {
	return (
		<a
			href={QUANBY_SITE}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(
				"inline-flex max-w-full items-center gap-2.5 rounded-md transition-opacity hover:opacity-90 sm:gap-3",
				tone === "onDark" ? "text-white" : "text-foreground",
				className
			)}
		>
			<Image
				src="/partners/quanby-legal-logo.png"
				alt=""
				width={40}
				height={40}
				unoptimized
				className="size-8 shrink-0 object-contain sm:size-9"
			/>
			<span className="text-sm leading-snug font-medium tracking-wide sm:text-base">
				Powered by {brand.accreditedFacility}, Supreme Court-accredited ENF (A.M. No. 24-10-14-SC)
			</span>
		</a>
	)
}
