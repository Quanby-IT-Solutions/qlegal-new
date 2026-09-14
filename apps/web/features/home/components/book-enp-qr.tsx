import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { cn } from "@/core/lib/utils"

/** QR that opens ENP booking — used in the How it works section. */
export function BookEnpQr({ className }: { className?: string }) {
	return (
		<Link
			href={"/book-appointments" as Route}
			className={cn(
				"group inline-flex shrink-0 flex-col items-center gap-3 transition-opacity hover:opacity-90",
				className
			)}
			aria-label="Book an ENP now"
		>
			<span className="rounded-xl border border-[var(--brand-royal)]/25 bg-white p-2.5 shadow-sm dark:border-white/15 dark:bg-[var(--brand-midnight-elevated)]">
				<Image
					src="/home/book-enp-qr.jpg"
					alt=""
					width={160}
					height={160}
					className="size-36 sm:size-40"
					aria-hidden
				/>
			</span>
			<span className="text-center text-sm font-bold tracking-tight text-[var(--brand-navy)] sm:text-base dark:text-white">
				Book an ENP now!
			</span>
		</Link>
	)
}
