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
				width={2023}
				height={777}
				sizes="(max-width: 640px) 24vw, 150px"
				className="h-auto w-full"
			/>
		</span>
	)
}
