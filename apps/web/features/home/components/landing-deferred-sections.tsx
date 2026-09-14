"use client"

import type { ReactNode } from "react"
import dynamic from "next/dynamic"

import type { HomeHref } from "@/features/auth/lib/admin-role"

const SectionFallback = ({ className = "min-h-64", id }: { className?: string; id?: string }) => (
	<div id={id} className={className} aria-hidden />
)

/**
 * Code-split below-fold sections, but keep SSR so crawlers get real HTML,
 * headings, internal links, and section JSON-LD in the first response.
 */
const HelpPaths = dynamic(
	() => import("@/features/home/help-paths").then(mod => mod.HelpPaths),
	{ loading: () => <SectionFallback id="help-paths" className="min-h-[480px]" /> }
)
const ServicesGrid = dynamic(
	() => import("@/features/home/services-grid").then(mod => mod.ServicesGrid),
	{ loading: () => <SectionFallback id="services" className="min-h-[420px]" /> }
)
const HowItWorks = dynamic(
	() => import("@/features/home/how-it-works").then(mod => mod.HowItWorks),
	{ loading: () => <SectionFallback id="how-it-works" className="min-h-[520px]" /> }
)
const ForBusinesses = dynamic(
	() => import("@/features/home/for-businesses").then(mod => mod.ForBusinesses),
	{ loading: () => <SectionFallback id="for-businesses" className="min-h-[560px]" /> }
)
const NotarizeOptions = dynamic(
	() => import("@/features/home/notarize-options").then(mod => mod.NotarizeOptions),
	{ loading: () => <SectionFallback id="notarize-options" className="min-h-[640px]" /> }
)
const NetworkSection = dynamic(
	() => import("@/features/home/network-section").then(mod => mod.NetworkSection),
	{ loading: () => <SectionFallback id="network" className="min-h-[720px]" /> }
)
const TrustedBy = dynamic(
	() => import("@/features/home/trusted-by").then(mod => mod.TrustedBy),
	{ loading: () => <SectionFallback id="partners" className="min-h-[420px]" /> }
)
const EnpPractice = dynamic(
	() => import("@/features/home/enp-practice").then(mod => mod.EnpPractice),
	{ loading: () => <SectionFallback id="enp-practice" className="min-h-[560px]" /> }
)
const Footer = dynamic(() => import("@/features/home/footer").then(mod => mod.Footer), {
	loading: () => <SectionFallback id="contact" className="min-h-[360px]" />,
})

export function LandingDeferredSections({
	isLoggedIn: _isLoggedIn,
	homeHref: _homeHref,
	faq,
}: {
	isLoggedIn: boolean
	homeHref: HomeHref
	faq: ReactNode
}) {
	// Avoid ScrollScene transforms on the new wireframe layout — they clipped
	// section headings and made mobile cards appear half-width under parallax.
	return (
		<div className="overflow-x-clip">
			<HelpPaths />
			<ServicesGrid />
			<HowItWorks />
			<ForBusinesses />
			<NotarizeOptions />
			<NetworkSection />
			<TrustedBy />
			<EnpPractice />
			{faq}
			<Footer />
		</div>
	)
}
