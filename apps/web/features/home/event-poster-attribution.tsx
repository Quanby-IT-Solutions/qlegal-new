import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

export function EventPosterAttribution({ landscape = false }: { landscape?: boolean }) {
	return (
		<span
			className={cn(
				"pointer-events-none absolute right-[2%] bottom-[2%] p-[1%]",
				landscape ? "w-[16%]" : "w-[26%]"
			)}
		>
			<Image
				src="/partners/quanby-legal-operated-wordmark.png"
				alt={`Operated by ${brand.operator}`}
				width={2048}
				height={784}
				sizes="(max-width: 640px) 24vw, 150px"
				className="h-auto w-full [clip-path:polygon(0_0,34.9%_0,34.9%_9%,100%_9%,100%_100%,0_100%)]"
			/>
		</span>
	)
}
