"use client"

import Image from "next/image"

import { cn } from "@/core/lib/utils"

const partners = [
	{
		name: "Supreme Court Accredited ENF",
		url: "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/",
		logo: "/partners/sc-ens-seal.png",
	},
	{
		name: "Supreme Court of the Philippines",
		url: "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/",
		logo: "/partners/sc-seal.png",
	},
	{
		name: "DICT National PKI",
		url: "https://dict.gov.ph/pnpki",
		logo: "/partners/pnpki-logo.png",
	},
	{
		name: "PropTech Consortium PH",
		url: "https://proptech.ph/",
		logo: "/partners/proptech-logo.png",
	},
	{
		name: "DOCONCHAIN Group",
		url: "https://doconchain.com",
		logo: "/partners/doconchain-logo.png",
	},
	{
		name: "Hyperledger Fabric",
		url: "https://www.ibm.com/topics/hyperledger",
		logo: "/partners/hyperledger-logo.png",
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
					src={`${partner.logo}?v=4`}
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
	const loop = [...partners, ...partners]

	return (
		<section className="bg-muted/20 relative overflow-hidden border-y py-12">
			<div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
				<h2 className="text-muted-foreground text-sm font-semibold tracking-wider uppercase">
					Aligned with trusted legal and technology standards
				</h2>
			</div>

			{/* Static wrap for reduced-motion — no clipped marquee strip */}
			<div className="mx-auto mt-8 hidden max-w-7xl flex-wrap justify-center gap-3 px-4 motion-reduce:flex sm:gap-4 sm:px-6 lg:px-8">
				{partners.map(partner => (
					<PartnerCard key={partner.name} partner={partner} />
				))}
			</div>

			<div className="relative mt-8 overflow-hidden motion-reduce:hidden">
				<div className="from-background pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-linear-to-r to-transparent sm:w-24 md:w-32" />
				<div className="from-background pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-linear-to-l to-transparent sm:w-24 md:w-32" />

				<div className="partner-marquee-track flex w-max gap-3 sm:gap-4">
					{loop.map((partner, index) => (
						<PartnerCard key={`${partner.name}-${index}`} partner={partner} />
					))}
				</div>
			</div>
		</section>
	)
}
