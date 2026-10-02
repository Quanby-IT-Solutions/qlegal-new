import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

const SIZE_CLASS = { sm: "size-3.5", md: "size-5" } as const

export function StarRow({
	rating,
	size = "sm",
	className,
}: {
	rating: number
	size?: keyof typeof SIZE_CLASS
	className?: string
}) {
	const rounded = Math.round(rating)
	return (
		<div
			className={cn("flex items-center gap-0.5", className)}
			role="img"
			aria-label={`${rating} out of 5 stars`}
		>
			{Array.from({ length: 5 }, (_, index) => {
				const filled = index < rounded
				return (
					<HugeiconsIcon
						key={index}
						icon={StarIcon}
						strokeWidth={filled ? 0 : 1.75}
						className={cn(
							SIZE_CLASS[size],
							filled ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
						)}
						aria-hidden
					/>
				)
			})}
		</div>
	)
}
