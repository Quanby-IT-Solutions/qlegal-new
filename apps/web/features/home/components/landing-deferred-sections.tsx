"use client"

import type { ReactNode } from "react"
import dynamic from "next/dynamic"

import type { HomeHref } from "@/features/auth/lib/admin-role"
import { ScrollScene } from "@/features/home/ui/scroll-parallax"

const SectionFallback = ({ className = "min-h-64", id }: { className?: string; id?: string }) => (
	<div id={id} className={className} aria-hidden />
)

const EnsCommissionAnnouncement = dynamic(
	() =>
		import("@/features/home/ens-commission-announcement").then(
			mod => mod.EnsCommissionAnnouncement
		),
	{ ssr: false, loading: () => <SectionFallback className="min-h-[680px]" /> }
)
const OnlineEnotarizationHighlights = dynamic(
	() =>
		import("@/features/home/online-enotarization-highlights").then(
			mod => mod.OnlineEnotarizationHighlights
		),
	{ ssr: false, loading: () => <SectionFallback className="min-h-[360px]" /> }
)
const TrustedBy = dynamic(() => import("@/features/home/trusted-by").then(mod => mod.TrustedBy), {
	ssr: false,
	loading: () => <SectionFallback className="min-h-40" />,
})
const Problem = dynamic(() => import("@/features/home/problem").then(mod => mod.Problem), {
	ssr: false,
	loading: () => <SectionFallback className="min-h-[620px]" />,
})
const HowItWorks = dynamic(
	() => import("@/features/home/how-it-works").then(mod => mod.HowItWorks),
	{
		ssr: false,
		loading: () => <SectionFallback id="how-it-works" className="min-h-[760px]" />,
	}
)
const DeferredDemoVideo = dynamic(
	() => import("@/features/home/components/deferred-demo-video").then(mod => mod.DeferredDemoVideo),
	{
		ssr: false,
		loading: () => (
			<SectionFallback id="demo" className="min-h-[640px] md:min-h-[800px] lg:min-h-[1000px]" />
		),
	}
)
const Features = dynamic(() => import("@/features/home/features").then(mod => mod.Features), {
	ssr: false,
	loading: () => <SectionFallback id="solutions" className="min-h-[760px]" />,
})
const Security = dynamic(() => import("@/features/home/security").then(mod => mod.Security), {
	ssr: false,
	loading: () => <SectionFallback id="security" className="min-h-[560px]" />,
})
const Availability = dynamic(
	() => import("@/features/home/availability").then(mod => mod.Availability),
	{
		ssr: false,
		loading: () => <SectionFallback className="min-h-[620px]" />,
	}
)
const FinalCTA = dynamic(() => import("@/features/home/final-cta").then(mod => mod.FinalCTA), {
	ssr: false,
	loading: () => <SectionFallback className="min-h-[420px]" />,
})
const Footer = dynamic(() => import("@/features/home/footer").then(mod => mod.Footer), {
	ssr: false,
	loading: () => <SectionFallback id="contact" className="min-h-[520px]" />,
})

export function LandingDeferredSections({
	isLoggedIn,
	homeHref,
	faq,
}: {
	isLoggedIn: boolean
	homeHref: HomeHref
	faq: ReactNode
}) {
	return (
		<>
			<ScrollScene depth={0.7} tilt={false}>
				<TrustedBy />
			</ScrollScene>
			<ScrollScene depth={1}>
				<EnsCommissionAnnouncement isLoggedIn={isLoggedIn} />
			</ScrollScene>
			<ScrollScene depth={0.85}>
				<OnlineEnotarizationHighlights />
			</ScrollScene>
			<ScrollScene depth={1.05} enableParallax={false}>
				<Problem />
			</ScrollScene>
			<ScrollScene depth={0.95} enableParallax={false}>
				<HowItWorks />
			</ScrollScene>
			<ScrollScene depth={1.1}>
				<DeferredDemoVideo />
			</ScrollScene>
			<ScrollScene depth={0.9}>
				<Features />
			</ScrollScene>
			<ScrollScene depth={0.95}>
				<Security />
			</ScrollScene>
			<ScrollScene depth={0.85}>
				<Availability />
			</ScrollScene>
			<ScrollScene depth={0.8} tilt={false}>
				{faq}
			</ScrollScene>
			<ScrollScene depth={1}>
				<FinalCTA isLoggedIn={isLoggedIn} homeHref={homeHref} />
			</ScrollScene>
			<ScrollScene depth={0.6} tilt={false}>
				<Footer />
			</ScrollScene>
		</>
	)
}
