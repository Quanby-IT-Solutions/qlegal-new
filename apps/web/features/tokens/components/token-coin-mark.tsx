import { cn } from "@/core/lib/utils"

/** Shared gold Q-coin mark for unified token balance UI. */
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
				"relative shrink-0 rounded-full border border-amber-100/70",
				size === "lg" ? "size-28 sm:size-32" : "size-16 sm:size-20",
				"bg-[radial-gradient(circle_at_30%_30%,#fff6bf_0%,#f6d365_38%,#e0a31a_72%,#9c6710_100%)]",
				"shadow-[inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-2px_6px_rgba(120,70,0,0.35),0_8px_18px_rgba(120,70,0,0.22)]",
				className
			)}
		>
			<div className="absolute inset-[11%] rounded-full border border-white/35" />
			<div className="absolute inset-[23%] rounded-full border border-amber-900/15" />
			<div
				className={cn(
					"absolute inset-0 flex items-center justify-center font-semibold tracking-wide text-amber-950/80",
					size === "lg" ? "text-3xl sm:text-4xl" : "text-xl sm:text-2xl"
				)}
			>
				Q
			</div>
		</div>
	)
}
