import {
	CourtHouseIcon,
	File01Icon,
	SecurityCheckIcon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"

const trustItems = [
	{
		icon: CourtHouseIcon,
		title: `Supreme Court-accredited ${brand.accreditedFacility} ENF`,
		subtitle: "Supreme Court-compliant electronic notarization facility & Electronic Notaries Public",
	},
	{
		icon: UserGroupIcon,
		title: "Legally Valid, Secure & Tamper-Proof",
		subtitle: "Same legal effect as traditional notarization, with blockchain-secured records.",
	},
	{
		icon: SecurityCheckIcon,
		title: "Bigger Savings & Less Hassle",
		subtitle: "Avoid unnecessary travel, printing, courier costs, and repeated visits.",
	},
	{
		icon: File01Icon,
		title: "Accessible Online Anywhere & Anytime",
		subtitle: "Book an ENP or attorney anytime & have your documents notarized",
	},
] as const

export function HeroTrustGrid({ className }: { className?: string }) {
	return (
		<ul
			className={cn(
				"grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-2.5 md:gap-3",
				className
			)}
		>
			{trustItems.map(item => (
				<li
					key={item.title}
					className={cn(
						"border-border/70 flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border bg-white/90 px-3.5 py-3.5 shadow-sm backdrop-blur-sm sm:gap-3 sm:px-3.5 sm:py-3.5 md:gap-3.5 md:px-4 md:py-4",
						"transition-[transform,box-shadow,border-color,background-color] duration-300 ease-out",
						"hover:-translate-y-0.5 hover:border-[var(--brand-royal)]/30 hover:bg-white hover:shadow-[0_10px_28px_-12px_rgba(15,40,80,0.28)]",
						"dark:border-white/10 dark:bg-[var(--brand-midnight-elevated)]/90 dark:hover:border-[var(--brand-royal-soft)]/40 dark:hover:bg-[var(--brand-midnight-elevated)]"
					)}
				>
					<span className="flex size-9 shrink-0 items-center justify-center text-[var(--brand-royal)] sm:size-9 md:size-10 dark:text-[var(--brand-royal-soft)]">
						<HugeiconsIcon
							icon={item.icon}
							strokeWidth={1.75}
							className="size-7 sm:size-7 md:size-8"
							aria-hidden
						/>
					</span>
					<div className="flex min-w-0 flex-1 flex-col">
						<span className="text-sm leading-snug font-bold tracking-tight break-words hyphens-auto text-[var(--brand-navy)] sm:text-[0.875rem] md:text-[0.95rem] dark:text-white">
							{item.title}
						</span>
						<span className="mt-1 text-xs leading-snug break-words hyphens-auto text-[var(--brand-navy)]/70 sm:text-[0.75rem] md:text-[0.8rem] dark:text-white/70">
							{item.subtitle}
						</span>
					</div>
				</li>
			))}
		</ul>
	)
}
