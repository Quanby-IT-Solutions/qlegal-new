"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	Building03Icon,
	Certificate01Icon,
	File02Icon,
	Home01Icon,
	NoteIcon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { BrandWave } from "@/features/home/brand-wave"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { findEnpUrl, startEnotarizationHref } from "@/features/home/lib/landing-cta-urls"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const services = [
	{
		slug: "affidavit",
		icon: NoteIcon,
		title: "Affidavit",
		description: "Personal, financial and other affidavits",
	},
	{
		slug: "spa-authorization",
		icon: SignatureIcon,
		title: "SPA / Authorization",
		description: "Special Power of Attorney and authorizations",
	},
	{
		slug: "contract",
		icon: File02Icon,
		title: "Contract",
		description: "Business, employment, lease and other agreements",
	},
	{
		slug: "deed-real-estate",
		icon: Home01Icon,
		title: "Deed / Real Estate",
		description: "Deeds of sale, donation, pledge and other property documents",
	},
	{
		slug: "corporate-document",
		icon: Building03Icon,
		title: "Corporate Document",
		description: "Corporate resolutions, by-laws and organizational documents",
	},
	{
		slug: "government-document",
		icon: Certificate01Icon,
		title: "Government Document",
		description: "Applications, certifications and official documents",
	},
] as const

const servicesJsonLd = {
	"@context": "https://schema.org",
	"@type": "ItemList",
	"name": "NotarioPH by QLegal electronic notarization document types",
	"description":
		"Common Philippine document types you can notarize online or in person with a Supreme Court–accredited Electronic Notary Public on NotarioPH by QLegal.",
	"numberOfItems": services.length,
	"itemListElement": services.map((service, index) => ({
		"@type": "ListItem",
		"position": index + 1,
		"item": {
			"@type": "Service",
			"name": service.title,
			"description": service.description,
			"url": findEnpUrl(`document=${service.slug}`),
			"serviceType": "Electronic notarization",
			"areaServed": "PH",
		},
	})),
}

export function ServicesGrid({
	isLoggedIn = false,
	homeHref = "/dashboard",
}: {
	isLoggedIn?: boolean
	homeHref?: HomeHref
}) {
	return (
		<section
			id="services"
			className="bg-background relative overflow-x-clip border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
			aria-labelledby="services-title"
		>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(servicesJsonLd) }}
			/>

			{/* Soft pixel wave — behind cards, low opacity, static */}
			<div
				aria-hidden
				className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[min(42%,280px)] overflow-hidden opacity-[0.28] sm:h-[min(48%,320px)] dark:opacity-[0.18]"
			>
				<BrandWave
					tone="light"
					idPrefix="services-wave-light"
					className="h-full opacity-100 dark:hidden"
				/>
				<BrandWave
					tone="onDark"
					idPrefix="services-wave-dark"
					className="hidden h-full opacity-100 dark:block"
				/>
			</div>

			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<header className="mx-auto max-w-2xl min-w-0 text-center">
					<MotionEffect
						inView
						fade
						slide={{ direction: "up", offset: 24 }}
						transition={{ duration: 0.5, ease: "easeOut" }}
					>
						<h2
							id="services-title"
							className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
						>
							What document do you need notarized?
						</h2>
						<p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:mt-3 sm:text-base md:text-lg">
							Choose a common document type to start electronic notarization with a verified ENP, or
							continue to booking for the full list of notarial services.
						</p>
					</MotionEffect>
				</header>

				{/*
				  SEO layout: semantic list of linked services, full visible copy,
				  and a readable 1/2/3 grid (not a cramped 6-up strip).
				*/}
				<ul className="mt-8 grid list-none grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
					{services.map((service, index) => {
						const href = startEnotarizationHref(isLoggedIn, homeHref) as Route

						return (
							<li key={service.slug} className="min-w-0">
								<MotionEffect
									inView
									fade
									slide={{ direction: "up", offset: 22 }}
									delay={index * 0.04}
									transition={{ duration: 0.45, ease: "easeOut" }}
									className="h-full"
								>
									<article className="h-full">
										<Link
											href={href}
											aria-label={`Start Electronic Notarization for ${service.title}: ${service.description}`}
											className={cn(
												"group border-border/60 bg-background/95 flex h-full flex-col rounded-xl border p-5 text-left backdrop-blur-[2px] sm:p-6",
												landingCardHoverClassName,
												"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
											)}
										>
											<span className="mb-4 flex size-11 items-center justify-center rounded-lg bg-[var(--brand-royal)]/8 text-[var(--brand-royal)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]">
												<HugeiconsIcon
													icon={service.icon}
													strokeWidth={1.75}
													className="size-6"
													aria-hidden
												/>
											</span>
											<h3 className="text-base font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white">
												{service.title}
											</h3>
											<p className="text-muted-foreground mt-2 flex-1 text-sm leading-relaxed">
												{service.description}
											</p>
											<span className="text-primary mt-4 text-sm font-semibold">
												Start Electronic Notarization
												<span aria-hidden> →</span>
											</span>
										</Link>
									</article>
								</MotionEffect>
							</li>
						)
					})}
				</ul>
			</div>
		</section>
	)
}
