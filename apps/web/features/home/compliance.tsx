"use client"

import Image from "next/image"
import { ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const SC_ENOTARY_RULES_URL = "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/"

const featuredCompliance = {
	eyebrow: "Accreditation",
	title: "Supreme Court-accredited ENF",
	description: `${brand.shortName} is built for Philippine electronic notarial workflows under Supreme Court eNotary rules: identity assurance, live sessions, sealed documents, and registry-ready records.`,
	link: SC_ENOTARY_RULES_URL,
	linkLabel: "Verify on sc.judiciary.gov.ph",
	seals: [
		{ src: "/partners/sc-ens-seal.png", alt: "Supreme Court Electronic Notary Services seal" },
		{ src: "/partners/sc-seal.png", alt: "Supreme Court of the Philippines seal" },
	],
}

function VerifyLink({ href, label }: { href: string; label: string }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className="text-primary focus-visible:ring-ring mt-3 inline-flex items-center gap-1 rounded-sm text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
		>
			{label}
			<HugeiconsIcon icon={ExternalLink} className="size-3.5" strokeWidth={2} aria-hidden />
		</a>
	)
}

export function Compliance() {
	return (
		<section id="compliance" className="relative overflow-hidden py-20 lg:py-28">
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(186,19,24)]/5 to-[rgb(2,26,74)]/5" />
			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						Accreditation
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Notarizations that hold up to scrutiny
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						Identity, live sessions, sealed documents, and registry-ready records in one Supreme
						Court–aligned electronic notarization workflow.
					</p>
				</MotionEffect>

				<div className="grid gap-5">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 20 }}
						transition={{ duration: 0.45 }}
						className="bg-background/80 relative overflow-hidden rounded-lg border p-6 shadow-sm md:col-span-2"
					>
						<div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
							<div className="flex shrink-0 items-center justify-center gap-3 sm:justify-start">
								{featuredCompliance.seals.map(seal => (
									<Image
										key={seal.src}
										src={seal.src}
										alt={seal.alt}
										width={88}
										height={88}
										className="size-[5.5rem] object-contain"
									/>
								))}
							</div>
							<div className="min-w-0 flex-1">
								<p className="text-primary text-xs font-semibold tracking-[0.18em] uppercase">
									{featuredCompliance.eyebrow}
								</p>
								<h3 className="mt-1 text-xl font-semibold sm:text-2xl">
									{featuredCompliance.title}
								</h3>
								<p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed sm:text-base">
									{featuredCompliance.description}
								</p>
								<VerifyLink href={featuredCompliance.link} label={featuredCompliance.linkLabel} />
							</div>
						</div>
					</MotionEffect>
				</div>
			</div>
		</section>
	)
}
