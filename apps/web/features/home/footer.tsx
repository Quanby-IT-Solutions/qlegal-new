"use client"

import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { FacebookIcon, LinkedinIcon, Location01Icon, YoutubeIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Logo } from "@/core/components/logo"
import { cn } from "@/core/lib/utils"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/core/components/ui/dialog"
import { env } from "@/env"

/** Legal links are env-driven (same pattern as settings) — rendered only when configured. */
const legalLinks = [
	{ title: "Privacy policy", href: env.NEXT_PUBLIC_PRIVACY_URL },
	{ title: "Terms of service", href: env.NEXT_PUBLIC_TERMS_URL },
].filter((link): link is { title: string; href: string } => Boolean(link.href))

const footerGroups = [
	{
		label: "Platform",
		items: [
			{ title: "How it works", href: "/#how-it-works" },
			{ title: "Solutions", href: "/#solutions" },
			{ title: "Book appointment", href: "/book-appointments" },
			{ title: "Verify document", href: "/verify/document" },
		],
	},
	{
		label: "Get started",
		items: [
			{ title: "Pricing", href: "/#get-started" },
			{ title: "Create account", href: "/register" },
			{ title: "Log in", href: "/login" },
			{ title: "Contact sales", href: "/#contact" },
		],
	},
	{
		label: "Compliance",
		items: [
			{
				title: "Supreme Court eNotary Rules",
				href: "https://sc.judiciary.gov.ph/enotary-services/enotarization-rules/",
			},
			{ title: "FAQs", href: "/#faqs" },
		],
	},
]

const offices = [
	{
		id: "metro-manila",
		name: "Metro Manila",
		address:
			"7F The Camden Place 2692 Dominga Street, Malate, Manila, 1004 Metro Manila, Philippines",
		phone: "+63 917 178 1290",
		href: "tel:+639171781290",
		coordinates: { latitude: 14.5617413, longitude: 120.9970145 },
	},
	{
		id: "quezon-city",
		name: "Quezon City",
		address:
			"Karlmed Bldg GF 46 Sct. Madrinan St, Diliman, Quezon City, 1103 Metro Manila, Philippines",
		phone: "+63 917 178 1391",
		href: "tel:+639171781391",
		coordinates: { latitude: 14.6356607, longitude: 121.0371239 },
		mapPreviewClassName: "sm:right-0 sm:left-auto lg:right-auto lg:left-1/2 lg:-translate-x-1/2",
	},
	{
		id: "legazpi-albay",
		name: "Legazpi, Albay",
		address: "4F DOSC Bldg. Landco Kapantawan, Legazpi City, 4500 Albay, Philippines",
		phone: "+63 52 201 1127",
		href: "tel:+63522011127",
		coordinates: { latitude: 13.1461681, longitude: 123.7493772 },
		mapPreviewClassName: "lg:left-1/2 lg:-translate-x-1/2",
	},
	{
		id: "legazpi-cabangan",
		name: "Legazpi, Cabangan",
		address: "3rd Floor Jonil's Bldg., Cabangan East, Legazpi City",
		phone: "+63 981 101 3843",
		href: "tel:+639811013843",
		coordinates: { latitude: 13.1414819, longitude: 123.7490229 },
		mapPreviewClassName: "lg:right-0 lg:left-auto",
	},
]

function googleMapsHref(coordinates: { latitude: number; longitude: number }) {
	return `https://www.google.com/maps/search/?api=1&query=${coordinates.latitude},${coordinates.longitude}`
}

function googleMapsEmbedHref(coordinates: { latitude: number; longitude: number }) {
	return `https://maps.google.com/maps?q=${coordinates.latitude},${coordinates.longitude}&z=17&output=embed`
}

const contactLinks = [
	{ label: "inquiries@quanbyit.com", href: "mailto:inquiries@quanbyit.com" },
	{ label: "https://quanbyit.com", href: "https://quanbyit.com" },
]

const socialLinks = [
	{
		label: "YouTube",
		href: "https://www.youtube.com/@QuanbySolutions",
		icon: YoutubeIcon,
	},
	{
		label: "Facebook - Quanby Solutions Inc.",
		href: "https://www.facebook.com/quanbysolutionsinc",
		icon: FacebookIcon,
	},
	{
		label: "Facebook - Quanby Legal",
		href: "https://www.facebook.com/profile.php?id=61575593270836",
		icon: FacebookIcon,
	},
	{
		label: "LinkedIn",
		href: "https://www.linkedin.com/company/qbsolinc/",
		icon: LinkedinIcon,
	},
]

const organizationJsonLd = {
	"@context": "https://schema.org",
	"@type": "Organization",
	"name": "Quanby Solutions Inc.",
	"alternateName": "Quanby Legal",
	"email": "inquiries@quanbyit.com",
	"url": "https://quanbyit.com",
	"sameAs": socialLinks.map(link => link.href),
	"contactPoint": offices.map(office => ({
		"@type": "ContactPoint",
		"contactType": office.name,
		"telephone": office.phone,
		"areaServed": office.id === "las-vegas" ? "US" : "PH",
	})),
	"location": offices.map(office => ({
		"@type": "Place",
		"name": office.name,
		"address": {
			"@type": "PostalAddress",
			"streetAddress": office.address,
		},
		"geo": {
			"@type": "GeoCoordinates",
			"latitude": office.coordinates.latitude,
			"longitude": office.coordinates.longitude,
		},
		"telephone": office.phone,
	})),
}

export function Footer() {
	return (
		<footer id="contact" className="bg-muted/30 border-t px-4 py-16 sm:px-6 lg:px-8">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
			/>
			<div className="mx-auto max-w-7xl space-y-10">
				<div className="grid gap-10 md:grid-cols-[1.2fr_2fr]">
					<div className="space-y-4">
						<Logo href={"/" as Route} text="Quanby Legal" size="default" />
						<p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
							Certified legal consultation and electronic notarization workflows for secure,
							compliant online service.
						</p>
						<p className="text-muted-foreground text-xs">
							&copy; {new Date().getFullYear()} Quanby Legal. All rights reserved.
						</p>
						{legalLinks.length > 0 ? (
							<div className="flex flex-wrap gap-x-4 gap-y-2">
								{legalLinks.map(link => (
									<a
										key={link.title}
										href={link.href}
										target="_blank"
										rel="noopener noreferrer"
										className="text-muted-foreground hover:text-foreground text-xs transition-colors"
									>
										{link.title}
									</a>
								))}
							</div>
						) : null}
					</div>

					<div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
						{footerGroups.map(group => (
							<div key={group.label}>
								<h3 className="mb-4 text-sm font-semibold">{group.label}</h3>
								<ul className="space-y-3">
									{group.items.map(item => {
										const external = item.href.startsWith("http")
										const className =
											"text-muted-foreground hover:text-foreground text-sm transition-colors"
										return (
											<li key={item.href}>
												{external ? (
													<a
														href={item.href}
														target="_blank"
														rel="noopener noreferrer"
														className={className}
													>
														{item.title}
													</a>
												) : (
													<Link href={item.href as Route} className={className}>
														{item.title}
													</Link>
												)}
											</li>
										)
									})}
								</ul>
							</div>
						))}

						<div>
							<h3 className="mb-4 text-sm font-semibold">Contact</h3>
							<div className="space-y-3">
								{contactLinks.map(link => (
									<a
										key={link.href}
										href={link.href}
										className="text-primary hover:text-primary/80 block text-sm font-semibold transition-colors"
									>
										{link.label}
									</a>
								))}
								<div className="flex items-center gap-2 pt-1">
									{socialLinks.map(link => (
										<a
											key={link.href}
											href={link.href}
											target="_blank"
											rel="noopener noreferrer"
											aria-label={link.label}
											className="border-primary/20 text-primary hover:border-primary/40 hover:bg-primary/10 flex size-9 items-center justify-center rounded-full border transition-colors"
										>
											<HugeiconsIcon
												icon={link.icon}
												strokeWidth={2}
												className="size-4.5"
												aria-hidden
											/>
										</a>
									))}
								</div>
							</div>
						</div>
					</div>
				</div>

				<div className="border-border/70 border-t pt-8">
					<h3 className="mb-5 text-sm font-semibold">Offices</h3>
					<div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
						{offices.map(office => (
							<div
								key={office.id}
								className="group/office hover:bg-background/70 focus-within:bg-background/70 relative -m-2 min-w-0 rounded-md p-2 transition-colors"
							>
								<h4 className="text-sm font-semibold">{office.name}</h4>
								<a
									href={office.href}
									className="text-primary hover:text-primary/80 mt-1 block text-sm font-semibold transition-colors"
								>
									{office.phone}
								</a>
								<a
									href={googleMapsHref(office.coordinates)}
									target="_blank"
									rel="noopener noreferrer"
									className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mt-1 flex rounded-sm text-xs leading-relaxed transition-colors focus-visible:ring-2 focus-visible:outline-none"
								>
									<HugeiconsIcon
										icon={Location01Icon}
										strokeWidth={2}
										className="mt-0.5 mr-1.5 size-3.5 shrink-0"
										aria-hidden
									/>
									{office.address}
								</a>
								<div
									className={cn(
										"pointer-events-none absolute bottom-full left-0 z-30 mb-3 w-[min(19rem,calc(100vw-2rem))] translate-y-1 opacity-0 transition-all duration-200 group-focus-within/office:pointer-events-auto group-focus-within/office:translate-y-0 group-focus-within/office:opacity-100 group-hover/office:pointer-events-auto group-hover/office:translate-y-0 group-hover/office:opacity-100",
										office.mapPreviewClassName
									)}
									aria-hidden="true"
								>
									<div className="bg-background overflow-hidden rounded-md border shadow-xl">
										<iframe
											title={`${office.name} office map`}
											src={googleMapsEmbedHref(office.coordinates)}
											loading="lazy"
											referrerPolicy="no-referrer-when-downgrade"
											tabIndex={-1}
											className="h-44 w-full border-0"
										/>
									</div>
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</footer>
	)
}
