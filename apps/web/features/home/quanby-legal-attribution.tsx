import Image from "next/image"

import { cn } from "@/core/lib/utils"

export function QuanbyLegalAttribution({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"relative inline-block aspect-[2048/784] w-24 shrink-0 align-middle",
				className
			)}
			role="img"
			aria-label="Operated by’ Quanby Legal"
		>
			<Image
				src="/partners/quanby-legal-operated-wordmark.png"
				alt=""
				fill
				sizes="(max-width: 640px) 110px, 160px"
				className="object-contain dark:hidden"
			/>
			<Image
				src="/partners/quanby-legal-operated-wordmark-dark.png"
				alt=""
				fill
				sizes="(max-width: 640px) 110px, 160px"
				className="hidden object-contain dark:block"
			/>
		</span>
	)
}
