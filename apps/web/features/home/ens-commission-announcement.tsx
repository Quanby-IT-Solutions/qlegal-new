"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { Calendar03Icon, ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Carousel,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
} from "@/core/components/ui/carousel"
import { cn } from "@/core/lib/utils"
import { useCommissionApplicationsModuleEnabled } from "@/features/platform-modules/api/platform-modules.hooks"

const slides = [
	{ src: "/post/1.jpg", alt: "Supreme Court explanation of an Electronic Notary Public" },
	{
		src: "/post/2.jpg",
		alt: "Required documents for applying to become an Electronic Notary Public",
	},
	{ src: "/post/3.jpg", alt: "Five-step Electronic Notary Public commissioning process" },
	{
		src: "/post/4.jpg",
		alt: "Electronic notarial commission applications opening August 10, 2026",
	},
]

const externalLinks = [
	["ENS microsite", "https://sc.judiciary.gov.ph/enotary-services/"],
	["ENS Helpdesk", "https://tinyurl.com/ENSHelpdeskForm"],
	["Read the Rules", "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/"],
] as const

export function EnsCommissionAnnouncement({ isLoggedIn = false }: { isLoggedIn?: boolean }) {
	const moduleEnabled = useCommissionApplicationsModuleEnabled()
	// Landing guide + carousel always stay visible; only the in-app apply route is gated.
	const canApplyInApp = isLoggedIn && moduleEnabled
	const applyHref = (canApplyInApp ? "/enp-commission-application" : "/register") as Route
	const applyLabel = canApplyInApp ? "Apply through QLegal" : "Apply as an ENP"

	return (
		<section
			className="bg-muted/20 relative overflow-hidden border-y py-16 lg:py-24"
			aria-labelledby="ens-announcement-title"
		>
			<div className="from-primary/8 via-background pointer-events-none absolute inset-0 bg-linear-to-br to-pink-500/8" />
			<div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8">
				<div>
					<div className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
						<HugeiconsIcon icon={Calendar03Icon} className="size-4" strokeWidth={2} /> Official ENS
						announcement
					</div>
					<h2 id="ens-announcement-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
						Electronic Notarial Commission Applications open August 10, 2026
					</h2>
					<p className="text-muted-foreground mt-5 leading-relaxed">
						The Supreme Court&apos;s Electronic Notary Services (ENS) is accepting applications from
						members of the Philippine Bar. Applicants must submit the required documents, complete
						assessment and a virtual summary hearing, and pass evaluation before a commission can be
						issued.
					</p>
					<p className="text-muted-foreground mt-3 leading-relaxed">
						A qualified Electronic Notary Public receives a commission valid for two years. Review
						the official requirements and process before applying.
					</p>
					<div className="mt-7 flex flex-wrap gap-3">
						<Link href={applyHref} className={cn(buttonVariants({ size: "lg" }), "gap-2")}>
							{applyLabel}
						</Link>
						<a
							href="https://www.facebook.com/share/p/1GHaTh6BD8/"
							target="_blank"
							rel="noopener noreferrer"
							className={cn(buttonVariants({ variant: "outline", size: "lg" }), "gap-2")}
						>
							Original Facebook post{" "}
							<HugeiconsIcon icon={ExternalLink} className="size-4" strokeWidth={2} />
						</a>
					</div>
					<div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
						{externalLinks.map(([label, href]) => (
							<a
								key={href}
								href={href}
								target="_blank"
								rel="noopener noreferrer"
								className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
							>
								{label}
								<HugeiconsIcon icon={ExternalLink} className="size-3.5" strokeWidth={2} />
							</a>
						))}
					</div>
				</div>
				<div className="bg-background shadow-primary/10 mx-auto w-full max-w-xl rounded-2xl border p-3 shadow-xl sm:p-5">
					<Carousel
						opts={{ loop: true }}
						aria-label="Electronic Notary Services announcement graphics"
					>
						<CarouselContent>
							{slides.map(slide => (
								<CarouselItem key={slide.src}>
									<div className="bg-muted overflow-hidden rounded-xl border">
										<Image
											src={slide.src}
											alt={slide.alt}
											width={1080}
											height={1350}
											sizes="(max-width: 1024px) 90vw, 50vw"
											className="h-auto w-full"
										/>
									</div>
								</CarouselItem>
							))}
						</CarouselContent>
						<CarouselPrevious
							className="left-1 sm:-left-12"
							aria-label="Previous announcement graphic"
						/>
						<CarouselNext className="right-1 sm:-right-12" aria-label="Next announcement graphic" />
					</Carousel>
					<p className="text-muted-foreground mt-3 text-center text-xs">
						Use the arrows or swipe to view all four official graphics.
					</p>
				</div>
			</div>
		</section>
	)
}
