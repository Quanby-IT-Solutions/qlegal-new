import Image from "next/image"

import { cn } from "@/core/lib/utils"

/** Shared Qredits token mark for ENP balance and purchase UI. */
export function TokenCoinMark({
	className,
	size = "lg",
}: {
	className?: string
	size?: "md" | "lg"
}) {
	return (
		<div
			aria-hidden
			className={cn(
				"relative shrink-0",
				size === "lg" ? "size-28 sm:size-32" : "size-16 sm:size-20",
				className
			)}
		>
			<Image
				src="/tokens/QLEGAL_QREDITS_token.png"
				alt=""
				fill
				sizes={size === "lg" ? "(max-width: 640px) 112px, 128px" : "(max-width: 640px) 64px, 80px"}
				className="object-contain drop-shadow-[0_6px_14px_rgba(120,70,0,0.28)]"
				priority={size === "lg"}
			/>
		</div>
	)
}
