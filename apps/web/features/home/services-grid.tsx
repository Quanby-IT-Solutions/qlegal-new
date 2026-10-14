"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	Building03Icon,
	Certificate01Icon,
	File02Icon,
	NoteIcon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"
import type { HomeHref } from "@/features/auth/lib/admin-role"
import { BrandWave } from "@/features/home/brand-wave"
import { landingCardHoverClassName } from "@/features/home/lib/landing-card-styles"
import { findEnpUrl, startEnotarizationHref } from "@/features/home/lib/landing-cta-urls"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const services = [
	{
		slug: "spa-authorization",
		icon: SignatureIcon,
		title: "Powers of Attorney",
		description:
			"Special Powers of Attorney (SPA), General Powers of Attorney, and authorizations.",
	},
	{
		slug: "affidavit",
		icon: NoteIcon,
		title: "Affidavits & Sworn Statements",
		description: "Affidavits of Loss, Joint Affidavits, Sworn Declarations, and Verifications.",
	},
	{
		slug: "contract",
		icon: File02Icon,
		title: "Commercial Contracts & Deeds",
		description: "Deeds of Sale, Lease Agreements, Deeds of Assignment, and loan documents.",
	},
	{
		slug: "corporate-document",
		icon: Building03Icon,
		title: "Corporate Documents",
		description:
			"Board Resolutions, Secretary's Certificates, Articles of Incorporation, and By-Laws.",
	},
	{
		slug: "academic-employment-records",
		icon: Certificate01Icon,
		title: "Academic & Employment Records",
		description: "Certifications, Diplomas, Transcripts (TOR), and employment contracts.",
	},
] as const

const servicesJsonLd = {
	"@context": "https://schema.org",
	"@type": "ItemList",
	"name": `${brand.name} electronic notarization document types`,
	"description": `Common Philippine document types you can notarize online or in person with a Supreme Court–accredited Electronic Notary Public on ${brand.name}.`,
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
							What Documents Can Be Electronically Notarized?
						</h2>
						<p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:mt-3 sm:text-base md:text-lg">
							Eligible Documents for Electronic Notarization (IEN &amp; REN):
						</p>
					</MotionEffect>
				</header>

				{/*
				  SEO layout: semantic list of linked services, full visible copy,
				  and a readable 1/2/3 grid (not a cramped 6-up strip).
				*/}
				<ul className="mt-8 grid list-none grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:grid-cols-6">
					{services.map((service, index) => {
						const href = startEnotarizationHref(isLoggedIn, homeHref) as Route

						return (
							<li
								key={service.slug}
								className={cn("min-w-0", index < 3 ? "lg:col-span-2" : "lg:col-span-3")}
							>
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
											aria-label={`Start ENotarization for ${service.title}: ${service.description}`}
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
												Start ENotarization
												<span aria-hidden> →</span>
											</span>
										</Link>
									</article>
								</MotionEffect>
							</li>
						)
					})}
				</ul>

				<div className="mt-10 sm:mt-12" aria-labelledby="document-preparation-title">
					<h2
						id="document-preparation-title"
						className="text-xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-2xl dark:text-white"
					>
						Document preparation &amp; eligibility
					</h2>
					<div className="mt-5 space-y-4">
						<article className="border-border/60 bg-background/95 rounded-xl border p-5 sm:p-6">
							<h3 className="text-base font-semibold text-[var(--brand-navy)] dark:text-white">
								Do I have to sign the electronic document before uploading?
							</h3>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
								As in the 2004 Notarial Rules, electronic documents requiring a{" "}
								<strong className="text-foreground font-semibold">
									jurat must be electronically signed in the presence of the ENP
								</strong>
								. Thus, they should not be signed before uploading to the ENF.{" "}
								<strong className="text-foreground font-semibold">
									Acknowledgement, affirmation and oath can be digitally signed
								</strong>{" "}
								and uploaded in the system prior to notarization.
							</p>
						</article>
						<article className="border-border/60 bg-background/95 rounded-xl border p-5 sm:p-6">
							<h3 className="text-base font-semibold text-[var(--brand-navy)] dark:text-white">
								Can I scan a paper document with wet signatures?
							</h3>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
								Yes. Scanned copies of paper documents with wet signatures are considered electronic
								documents for purposes of the Rules on eNotarization.
							</p>
						</article>
						<article className="border-border/60 bg-background/95 rounded-xl border p-5 sm:p-6">
							<h3 className="text-base font-semibold text-[var(--brand-navy)] dark:text-white">
								What document cannot be electronically notarized?
							</h3>
							<p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
								<strong className="text-foreground font-semibold">
									Execution of notarial wills, deposition taking, and paper documents and
									instruments with wet signatures or marks
								</strong>{" "}
								are strictly not covered and cannot be notarized electronically.
							</p>
						</article>
					</div>
				</div>
			</div>
		</section>
	)
}
