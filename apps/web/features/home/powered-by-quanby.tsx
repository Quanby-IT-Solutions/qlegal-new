import Image from "next/image"

import { cn } from "@/core/lib/utils"

const QUANBY_SITE = "https://quanbyit.com"

/**
 * Compact “Powered by Quanby Solutions Inc.” attribution with company mark.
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
				"inline-flex items-center gap-2 rounded-md transition-opacity hover:opacity-90",
				tone === "onDark"
					? "text-white/70 hover:text-white/90"
					: "text-muted-foreground hover:text-foreground",
				className
			)}
		>
			<Image
				src="/partners/quanby-logo.png?v=2"
				alt=""
				width={22}
				height={22}
				unoptimized
				className="size-5.5 shrink-0 object-contain sm:size-6"
			/>
			<span className="text-[11px] leading-none tracking-wide sm:text-xs">
				powered by <span className="font-medium">Quanby Solutions Inc.</span>
			</span>
		</a>
	)
}
