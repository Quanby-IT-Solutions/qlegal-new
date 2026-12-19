import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

export function QuanbyLegalAttribution({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"relative inline-block aspect-[2023/777] w-24 shrink-0 align-middle",
				className
			)}
			role="img"
			aria-label={`Operated by ${brand.operator}`}
		>
			<Image
				src="/partners/quanby-legal-operated-wordmark.png"
				alt=""
				fill
				sizes="(max-width: 640px) 110px, 160px"
				className="object-contain dark:hidden"
			/>
			{/* White knockout lockup: the purple "QUANBY" reads too dim on the navy dark theme. */}
			<Image
				src="/partners/quanby-legal-operated-wordmark-white.png"
				alt=""
				fill
				sizes="(max-width: 640px) 110px, 160px"
				className="hidden object-contain dark:block"
			/>
		</span>
	)
}
