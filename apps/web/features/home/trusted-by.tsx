"use client"

import Image from "next/image"

import { cn } from "@/core/lib/utils"

const SC_ENOTARY_RULES_URL = "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/"

const supremeCourtSeals = [
	{
		name: "Supreme Court Electronic Notary Services seal",
		logo: "/partners/sc-ens-seal.png",
	},
	{
		name: "Supreme Court of the Philippines seal",
		logo: "/partners/sc-seal.png",
	},
]

const partners = [
	{
		name: "Gorriceta Africa Cauton & Saavedra",
		url: "https://gorricetalaw.com/",
		logo: "/partners/gorriceta-logo-clean.png",
	},
	{
		name: "NotarioPH",
		url: "https://www.notaryoph.com/",
		logo: "/partners/notarioph-logo-clean.png",
	},
	{
		name: "DICT National PKI",
		url: "https://dict.gov.ph/pnpki",
		logo: "/partners/pnpki-logo.png",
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
			<span className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-lg bg-white px-3 py-2">
				<Image
					src={`${partner.logo}?v=11`}
					alt={`${partner.name} logo`}
					width={220}
					height={96}
					className="max-h-20 w-auto max-w-[92%] object-contain"
					unoptimized
				/>
			</span>
			<span className="text-foreground text-center text-sm leading-snug font-medium">
				{partner.name}
			</span>
		</a>
	)
}

export function AccreditationBanner({ className }: { className?: string }) {
	return (
		<a
			href={SC_ENOTARY_RULES_URL}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(
				"group from-primary/12 via-background/90 to-accent/10 hover:border-primary/35 focus-visible:ring-ring relative mx-auto flex w-full max-w-3xl overflow-hidden rounded-2xl border border-[rgb(91,26,128)]/15 bg-linear-to-br p-4 shadow-[0_10px_40px_-24px_rgba(91,26,128,0.55)] backdrop-blur transition-colors focus-visible:ring-2 focus-visible:outline-none sm:p-5",
				className
			)}
		>
			<div className="pointer-events-none absolute -top-16 -right-10 size-40 rounded-full bg-[rgb(233,30,140)]/10 blur-3xl" />
			<div className="pointer-events-none absolute -bottom-20 -left-8 size-44 rounded-full bg-[rgb(91,26,128)]/10 blur-3xl" />

			<div className="relative flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
				<div className="flex items-center justify-center gap-3 sm:justify-start">
					{supremeCourtSeals.map(seal => (
						<Image
							key={seal.logo}
							src={`${seal.logo}?v=7`}
							alt={seal.name}
							width={80}
							height={80}
							className="size-16 object-contain sm:size-20"
							unoptimized
						/>
					))}
				</div>

				<div className="min-w-0 flex-1 text-center sm:text-left">
					<p className="text-primary text-[0.65rem] font-semibold tracking-[0.22em] uppercase">
						Official accreditation
					</p>
					<p className="text-foreground mt-1 text-base font-semibold sm:text-lg">
						Supreme Court accredited ENF
					</p>
					<p className="text-muted-foreground mt-1 text-xs leading-relaxed sm:text-sm">
						Electronic Notary Services aligned with Supreme Court of the Philippines eNotarization
						rules.
						<span className="text-primary ml-1 font-medium group-hover:underline">Learn more</span>
					</p>
				</div>
			</div>
		</a>
	)
}

export function TrustedBy() {
	// Enough logos per half so wide screens stay filled during the loop.
	const sequence = [...partners, ...partners, ...partners]

	return (
		<section className="bg-muted/20 relative overflow-hidden border-y py-12">
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<h2 className="text-muted-foreground text-center text-sm font-semibold tracking-wider uppercase">
					Aligned with trusted legal and technology standards
				</h2>
			</div>

			{/* Static wrap for reduced-motion */}
			<div className="mx-auto mt-8 hidden max-w-7xl flex-wrap justify-center gap-3 px-4 motion-reduce:flex sm:gap-4 sm:px-6 lg:px-8">
				{partners.map(partner => (
					<PartnerCard key={partner.name} partner={partner} />
				))}
			</div>

			<div className="relative mt-8 overflow-hidden motion-reduce:hidden">
				<div className="from-muted/20 pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-linear-to-r to-transparent sm:w-12" />
				<div className="from-muted/20 pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-linear-to-l to-transparent sm:w-12" />

				<div className="partner-marquee-track flex w-max">
					<div className="flex shrink-0 gap-3 pe-3 sm:gap-4 sm:pe-4">
						{sequence.map((partner, index) => (
							<PartnerCard key={`a-${partner.name}-${index}`} partner={partner} />
						))}
					</div>
					<div className="flex shrink-0 gap-3 pe-3 sm:gap-4 sm:pe-4" aria-hidden>
						{sequence.map((partner, index) => (
							<PartnerCard key={`b-${partner.name}-${index}`} partner={partner} />
						))}
					</div>
				</div>
			</div>
		</section>
	)
}
