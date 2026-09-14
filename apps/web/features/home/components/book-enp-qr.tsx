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
				"group inline-flex flex-col items-center gap-4 transition-opacity hover:opacity-90",
				className
			)}
			aria-label="Book an ENP now"
		>
			<span className="text-center text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl dark:text-white">
				Book an ENP now!
			</span>
			<Image
				src="/home/book-enp-qr.jpg"
				alt=""
				width={180}
				height={180}
				className="size-36 sm:size-40"
				aria-hidden
			/>
		</Link>
	)
}
