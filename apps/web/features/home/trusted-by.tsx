"use client"

import Image from "next/image"

import { cn } from "@/core/lib/utils"

const partners = [
	{
		name: "Quanby Solutions Inc",
		url: "https://quanby.com",
		logo: "/partners/quanby-logo.png",
	},
	{
		name: "Quanby Legal",
		url: "https://quanbylegal.com",
		logo: "/partners/quanby-legal-logo.png",
	},
]

function PartnerCard({ partner }: { partner: (typeof partners)[number] }) {
	return (
		<a
			href={partner.url}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(
				"bg-background hover:border-primary/40 flex w-[15.5rem] shrink-0 flex-col items-center justify-center gap-3 rounded-xl border px-4 py-5 shadow-sm transition-colors sm:w-[17rem]",
				"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
			)}
		>
			<span className="relative flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-white">
				<Image
					src={`${partner.logo}?v=5`}
					alt={`${partner.name} logo`}
					width={220}
					height={80}
					className="h-16 w-auto max-w-[92%] object-contain"
					unoptimized
				/>
			</span>
			<span className="text-foreground text-center text-sm leading-snug font-medium">
				{partner.name}
			</span>
		</a>
	)
}

export function TrustedBy() {
	return (
		<section className="bg-muted/20 relative overflow-hidden border-y py-12">
			<div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
				<h2 className="text-muted-foreground text-sm font-semibold tracking-wider uppercase">
					Aligned with trusted legal and technology standards
				</h2>
			</div>

			<div className="mx-auto mt-8 flex max-w-7xl flex-wrap justify-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
				{partners.map(partner => (
					<PartnerCard key={partner.name} partner={partner} />
				))}
			</div>
		</section>
	)
}
