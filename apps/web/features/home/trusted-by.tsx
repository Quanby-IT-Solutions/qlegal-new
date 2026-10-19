"use client"

import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const partners = [
	{
		name: "Supreme Court of the Philippines",
		logo: "/partners/sc-seal.png",
		url: "https://sc.judiciary.gov.ph/",
	},
	{
		name: "PNPKI",
		logo: "/partners/pnpki-logo.png",
		url: "https://www.dict.gov.ph/",
	},
	{
		name: "Gorriceta Africa Cauton & Saavedra",
		logo: "/partners/gorriceta-logo-clean.png",
		url: "https://gorricetalaw.com/",
	},
	{
		name: brand.shortName,
		logo: "/partners/quanby-legal-logo.png",
		url: "https://quanbylegal.com",
	},
	{
		name: "Hyperledger",
		logo: "/partners/hyperledger-logo.png",
		url: "https://www.hyperledger.org/",
	},
	{
		name: "HyperVerge",
		logo: "/partners/hyperverge-logo-clean.png",
		url: "https://hyperverge.co/",
	},
	{
		name: "DocOnChain",
		logo: "/partners/doconchain-logo-clean.png",
		url: "https://doconchain.com/",
	},
	{
		name: "JuanPay",
		logo: "/partners/juanpay-logo-clean.png",
		url: "https://juanpay.ph/",
	},
] as const

function PartnerCard({ partner, index }: { partner: (typeof partners)[number]; index: number }) {
	return (
		<MotionEffect
			inView
			fade
			slide={{ direction: "up", offset: 20 }}
			delay={index * 0.04}
			transition={{ duration: 0.45, ease: "easeOut" }}
			className="min-w-0"
		>
			<a
				href={partner.url}
				target="_blank"
				rel="noopener noreferrer"
				className={cn(
					"group border-border/60 bg-background flex h-full flex-col items-center justify-center gap-3 rounded-xl border px-4 py-5",
					landingCardHoverClassName,
					"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
				)}
			>
				<span className="relative flex h-16 w-full items-center justify-center overflow-hidden rounded-lg bg-white px-2 py-1">
					<Image
						src={partner.logo}
						alt={`${partner.name} logo`}
						width={180}
						height={64}
						className="max-h-12 w-auto max-w-[90%] object-contain transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
					/>
				</span>
				<span className="text-foreground/90 group-hover:text-foreground line-clamp-2 text-center text-xs leading-snug font-medium transition-colors duration-300 sm:text-sm">
					{partner.name}
				</span>
			</a>
		</MotionEffect>
	)
}

export function TrustedBy() {
	return (
		<section
			id="partners"
			className="bg-muted/25 relative overflow-x-clip border-y border-[var(--brand-navy)]/10 py-12 sm:py-16 dark:border-white/10"
			aria-labelledby="partners-title"
		>
			<div className="mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5, ease: "easeOut" }}
					className="mx-auto max-w-2xl text-center"
				>
					<h2
						id="partners-title"
						className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl dark:text-white"
					>
						Built With Trusted Institutions
					</h2>
					<p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:text-base">
						Aligned with Philippine legal and technology partners who help keep notarization secure
						and accessible.
					</p>
				</MotionEffect>

				<ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
					{partners.map((partner, index) => (
						<li key={partner.name}>
							<PartnerCard partner={partner} index={index} />
						</li>
					))}
				</ul>
			</div>
		</section>
	)
}
