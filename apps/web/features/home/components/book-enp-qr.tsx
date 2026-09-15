import Image from "next/image"

import { cn } from "@/core/lib/utils"

/** Static QR for scheduling with an ENP — used in the How it works section. */
export function BookEnpQr({ className }: { className?: string }) {
	return (
		<div
			className={cn(
				"flex h-full w-full flex-col items-center justify-center gap-4 text-center",
				className
			)}
			role="group"
			aria-label="Scan to schedule with an ENP"
		>
			<p className="text-lg font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
				Scan to schedule with an ENP
			</p>
			<Image
				src="/home/book-enp-qr.jpg"
				alt="QR code to schedule with an ENP"
				width={160}
				height={160}
				className="size-32 sm:size-36"
			/>
		</div>
	)
}
