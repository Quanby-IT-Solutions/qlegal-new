"use client"

import Image from "next/image"
import { Calendar03Icon, ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	Carousel,
	CarouselContent,
	CarouselItem,
	CarouselNext,
	CarouselPrevious,
} from "@/core/components/ui/carousel"

const slides = [
	{
		src: "/post/enotarization-launch-oct-19-2026.jpg",
		alt: "Electronic notarization official launch on October 19, 2026",
	},
	{ src: "/post/1.jpg", alt: "Supreme Court explanation of an Electronic Notary Public" },
	{
		src: "/post/2.jpg",
		alt: "Required documents for applying to become an Electronic Notary Public",
	},
	{ src: "/post/3.jpg", alt: "Five-step Electronic Notary Public commissioning process" },
]

const externalLinks = [
	["ENS microsite", "https://sc.judiciary.gov.ph/enotarization/"],
	["ENS Helpdesk", "https://tinyurl.com/ENSHelpdeskForm"],
	["Read the Rules", "https://tinyurl.com/RulesOnElectronicNotarization"],
] as const

export function EnsCommissionAnnouncement(_props: { isLoggedIn?: boolean }) {
	return (
		<section
			className="bg-muted/20 relative overflow-hidden border-y py-16 lg:py-24"
			aria-labelledby="ens-announcement-title"
		>
			<div className="from-primary/8 via-background pointer-events-none absolute inset-0 bg-linear-to-br to-pink-500/8" />
			<div className="relative mx-auto grid max-w-7xl xl:max-w-[88rem] 2xl:max-w-[100rem] 2xl:px-10 min-[1920px]:max-w-[112rem] min-[1920px]:px-12 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-16 items-center gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8">
				<div>
					<div className="text-primary border-primary/20 bg-primary/10 mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
						<HugeiconsIcon icon={Calendar03Icon} className="size-4" strokeWidth={2} /> Official ENS
						announcement
					</div>
					<h2 id="ens-announcement-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
						Electronic Notarization (eNotarization) is coming soon!
					</h2>
					<p className="text-muted-foreground mt-5 text-justify leading-relaxed">
						Starting <strong>October 19, 2026</strong>, eNotarization will officially become
						operational following, among others, the commissioning of the first batch of qualified
						Electronic Notaries Public (ENPs), who will perform notarial acts in accordance with the{" "}
						<em>Rules on Electronic Notarization</em>.
					</p>
					<p className="text-muted-foreground mt-3 text-justify leading-relaxed">
						For more information, you may refer to the Electronic Notary Services (ENS) microsite.
						For concerns and questions, you may submit them through the ENS Helpdesk Form. You may
						also access the Rules on Electronic Notarization through the official links below.
					</p>
					<div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm">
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
						Use the arrows or swipe to view all official ENS graphics.
					</p>
				</div>
			</div>
		</section>
	)
}
