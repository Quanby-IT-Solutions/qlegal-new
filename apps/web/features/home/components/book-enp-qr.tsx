import Image from "next/image"

import { brand } from "@/core/brand/brand"

import { cn } from "@/core/lib/utils"

/** Static QR for scheduling with an ENP — used in the How it works section. */
export function BookEnpQr({ className }: { className?: string }) {
	return (
		<div
			className={cn("mx-auto flex w-full max-w-2xl flex-col items-center text-center", className)}
			role="group"
			aria-labelledby="book-enp-qr-title"
		>
			<h3
				id="book-enp-qr-title"
				className="w-full text-2xl font-bold tracking-tight text-balance text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
			>
				Scan To Schedule With An ENP
			</h3>
			<Image
				src="/home/notario-consultation-qr.png"
				alt={`QR code to open the ${brand.shortName} consultation link`}
				width={240}
				height={240}
				className="mt-6 size-48 sm:mt-8 sm:size-56 md:size-60"
			/>
		</div>
	)
}
