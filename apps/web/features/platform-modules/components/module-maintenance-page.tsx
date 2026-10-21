import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"
import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export function ModuleMaintenancePage({
	moduleName,
	description,
}: {
	moduleName: "notarization" | "appointments"
	description: string
}) {
	const title =
		moduleName === "appointments"
			? "Appointments are temporarily unavailable"
			: "Online notarization is temporarily unavailable"

	return (
		<main className="relative isolate min-h-[calc(100vh-7rem)] overflow-hidden rounded-3xl bg-[#fbfaff] px-5 py-8 text-[#202064] sm:px-10 sm:py-12 lg:px-16 lg:py-14">
			<div className="pointer-events-none absolute top-28 -right-32 -z-10 size-[34rem] rounded-full bg-[#f0effb] sm:size-[48rem]" />
			<div className="mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-[0.88fr_1.12fr] lg:gap-4">
				<div className="order-2 max-w-2xl lg:order-1">
					<Image
						src={brandAssets.header}
						alt={`${brand.name} logo`}
						width={420}
						height={100}
						className="mb-14 h-auto w-64 object-contain object-left sm:mb-20 sm:w-72"
					/>
					<p className="mb-4 text-sm font-semibold tracking-[0.28em] text-[#8189dc] uppercase">
						We’ll be back soon
					</p>
					<h1 className="max-w-xl text-4xl leading-[1.08] font-bold tracking-tight text-[#211f69] sm:text-5xl lg:text-[4rem]">
						{title}
					</h1>
					<p className="mt-7 max-w-xl text-base leading-8 text-[#6670a2] sm:text-lg">
						{description} Please check back shortly. Thank you for your patience!
					</p>
					<div className="mt-9 flex flex-col gap-4 text-sm sm:flex-row sm:items-center sm:gap-7">
						<div className="flex items-center gap-3">
							<span
								className="flex size-11 items-center justify-center rounded-full border-2 border-[#6d70d9] text-2xl leading-none text-[#6d70d9]"
								aria-hidden="true"
							>
								◷
							</span>
							<span>
								<span className="block text-[#8189dc]">Estimated downtime</span>
								<strong className="text-base text-[#211f69]">A few hours</strong>
							</span>
						</div>
						<span className="hidden h-12 w-px bg-[#c9c9e1] sm:block" aria-hidden="true" />
						<div>
							<span className="block text-[#8189dc]">Need assistance?</span>
							<a
								className="text-base font-semibold text-[#211f69] hover:underline"
								href="mailto:qlegal@quanbyit.com"
							>
								qlegal@quanbyit.com
							</a>
						</div>
					</div>
					<Link
						href={"/dashboard" as Route}
						className={cn(
							buttonVariants({ variant: "outline" }),
							"mt-8 border-[#c8c8e7] bg-white/70 text-[#302e77] hover:bg-white"
						)}
					>
						Return to dashboard
					</Link>
					<Link
						href={"/messages?support=tech" as Route}
						className={cn(
							buttonVariants({ variant: "default" }),
							"mt-3 bg-[#5b56c9] text-white hover:bg-[#4944b0]"
						)}
					>
						Chat with {brand.name} Tech Team
					</Link>
				</div>
				<div className="order-1 flex justify-center lg:order-2">
					<Image
						src="/notario-maintenance-hero.png"
						alt="Laptop, notary book, and seal prepared for maintenance work"
						width={1254}
						height={1254}
						priority
						className="h-auto w-full max-w-[38rem] object-contain"
					/>
				</div>
			</div>
		</main>
	)
}
