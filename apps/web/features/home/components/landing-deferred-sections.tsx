"use client"

import type { ReactNode } from "react"
import dynamic from "next/dynamic"

import type { HomeHref } from "@/features/auth/lib/admin-role"

const SectionFallback = ({ className = "min-h-64", id }: { className?: string; id?: string }) => (
	<div id={id} className={className} aria-hidden />
)

const EnsCommissionAnnouncement = dynamic(
	() =>
		import("@/features/home/ens-commission-announcement").then(
			mod => mod.EnsCommissionAnnouncement
		),
	{ loading: () => <SectionFallback className="min-h-[680px]" /> }
)
const TrustedBy = dynamic(() => import("@/features/home/trusted-by").then(mod => mod.TrustedBy), {
	loading: () => <SectionFallback className="min-h-40" />,
})
const Problem = dynamic(() => import("@/features/home/problem").then(mod => mod.Problem), {
	loading: () => <SectionFallback className="min-h-[620px]" />,
})
const HowItWorks = dynamic(
	() => import("@/features/home/how-it-works").then(mod => mod.HowItWorks),
	{
		loading: () => <SectionFallback id="how-it-works" className="min-h-[760px]" />,
	}
)
const Features = dynamic(() => import("@/features/home/features").then(mod => mod.Features), {
	loading: () => <SectionFallback id="solutions" className="min-h-[760px]" />,
})
const Availability = dynamic(
	() => import("@/features/home/availability").then(mod => mod.Availability),
	{
		loading: () => <SectionFallback className="min-h-[620px]" />,
	}
)
const CTA = dynamic(() => import("@/features/home/cta").then(mod => mod.CTA), {
	loading: () => <SectionFallback id="get-started" className="min-h-[520px]" />,
})
const FinalCTA = dynamic(() => import("@/features/home/final-cta").then(mod => mod.FinalCTA), {
	loading: () => <SectionFallback className="min-h-[420px]" />,
})
const Footer = dynamic(() => import("@/features/home/footer").then(mod => mod.Footer), {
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
			<EnsCommissionAnnouncement isLoggedIn={isLoggedIn} />
			<TrustedBy />
			<Problem />
			<HowItWorks />
			<Features />
			<Availability />
			<CTA />
			{faq}
			<FinalCTA isLoggedIn={isLoggedIn} homeHref={homeHref} />
			<Footer />
		</>
	)
}
