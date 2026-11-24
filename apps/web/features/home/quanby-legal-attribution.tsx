import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

export function QuanbyLegalAttribution({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"relative inline-block aspect-[2048/784] w-24 shrink-0 align-middle dark:aspect-[976/396]",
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
				className="object-contain [clip-path:polygon(0_0,34.9%_0,34.9%_9%,100%_9%,100%_100%,0_100%)] dark:hidden"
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
