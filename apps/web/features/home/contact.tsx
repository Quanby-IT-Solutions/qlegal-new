"use client"

import { useState, useSyncExternalStore } from "react"
import {
	Briefcase01Icon,
	BubbleChatIcon,
	Location01Icon,
	PlayCircleIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { canUseGoogleMapsUi } from "@/core/lib/browser-capabilities"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const email = {
	title: "inquiries@notario.ph",
	href: "mailto:inquiries@notario.ph",
}

const socialChannels = [
	{
		id: "youtube",
		icon: PlayCircleIcon,
		label: "YouTube",
		title: "@QuanbySolutions",
		href: "https://www.youtube.com/@QuanbySolutions",
	},
	{
		id: "facebook-quanby-solutions",
		icon: BubbleChatIcon,
		label: "Facebook",
		title: "Quanby Solutions, Inc.",
		href: "https://www.facebook.com/quanbysolutionsinc",
	},
	{
		id: "facebook-quanby-legal",
		icon: BubbleChatIcon,
		label: "Facebook",
		title: brand.operator,
		href: "https://www.facebook.com/profile.php?id=61575593270836",
	},
	{
		id: "linkedin",
		icon: Briefcase01Icon,
		label: "LinkedIn",
		title: "Quanby Solutions, Inc.",
		href: "https://www.linkedin.com/company/quanby-solutions",
	},
]

const offices = [
	{
		id: "metro-manila",
		label: "Metro Manila",
		phone: "+63 917 178 1290",
		href: "tel:+639171781290",
		address:
			"7F The Camden Place 2692 Dominga Street, Malate, Manila, 1004 Metro Manila, Philippines.",
		/** The Aston Place by DMCI Homes, Dominga St, Pasay */
		coords: { lat: 14.55835, lng: 120.99785 },
	},
	{
		id: "quezon-city",
		label: "Quezon City",
		phone: "+63 917 178 1391",
		href: "tel:+639171781391",
		address:
			"Karlmed Bldg GF 46 Sct. Madriñan St, Diliman, Quezon City, 1103 Metro Manila, Philippines.",
		coords: { lat: 14.6354971, lng: 121.0369456 },
	},
	{
		id: "legazpi",
		label: "Legazpi",
		phone: "+63 52 201 1127",
		href: "tel:+63522011127",
		address: "4F DOSC Bldg, Landco Kapantawan, Legazpi City, 4500 Albay, Philippines.",
		/** Delos Santos Commercial (DOSC) Bldg — Landco Access Rd, across from Metro/Pacific Mall */
		coords: { lat: 13.14453, lng: 123.74874 },
	},
	{
		id: "las-vegas",
		label: "Las Vegas",
		phone: "+1 775 242 4442",
		href: "tel:+17752424442",
		address: "732 S 6th St. Ste R Las Vegas, NV 89101 USA.",
		coords: { lat: 36.1609871, lng: -115.1450478 },
	},
] as const

type Office = (typeof offices)[number]

function googleMapEmbedSrc(lat: number, lng: number) {
	return `https://maps.google.com/maps?q=${lat},${lng}&z=17&output=embed`
}

function googleMapExternalHref(lat: number, lng: number) {
	return `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lng}`
}

/** OpenStreetMap — used when Google Maps UI is unsafe on the browser. */
function openStreetMapExternalHref(lat: number, lng: number) {
	return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`
}

function OfficeLocationPanel({ office }: { office: Office }) {
	const mapMode = useSyncExternalStore(
		() => () => {},
		() => (canUseGoogleMapsUi() ? "google" : "fallback"),
		() => "pending" as const
	)

	const { lat, lng } = office.coords

	if (mapMode !== "google") {
		return (
			<div className="bg-background flex min-h-80 flex-col overflow-hidden rounded-xl border shadow-sm lg:min-h-full">
				<div className="flex flex-1 flex-col justify-center gap-4 px-6 py-8">
					<span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-md">
						<HugeiconsIcon icon={Location01Icon} strokeWidth={2} className="size-5" aria-hidden />
					</span>
					<div>
						<p className="text-foreground text-base font-semibold">{office.label}</p>
						<p className="text-muted-foreground mt-2 text-sm leading-relaxed">{office.address}</p>
					</div>
					{mapMode === "fallback" ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							Interactive Google Maps is unavailable in this browser. Use the address above, or open
							the location in OpenStreetMap.
						</p>
					) : null}
				</div>
				<div className="flex items-center justify-between gap-3 border-t px-4 py-3">
					<p className="text-muted-foreground truncate text-sm">{office.label}</p>
					{mapMode === "fallback" ? (
						<a
							href={openStreetMapExternalHref(lat, lng)}
							target="_blank"
							rel="noopener noreferrer"
							className="text-primary hover:text-primary/80 shrink-0 text-sm font-medium transition-colors"
						>
							Open in OpenStreetMap
						</a>
					) : (
						<span className="text-muted-foreground text-sm">Loading…</span>
					)}
				</div>
			</div>
		)
	}

	return (
		<div className="bg-background flex min-h-80 flex-col overflow-hidden rounded-xl border shadow-sm lg:min-h-full">
			<iframe
				key={office.id}
				title={`Map of ${office.label} office`}
				src={googleMapEmbedSrc(lat, lng)}
				className="min-h-80 w-full flex-1 border-0 lg:min-h-[28rem]"
				loading="lazy"
				referrerPolicy="no-referrer-when-downgrade"
				allowFullScreen
			/>
			<div className="flex items-center justify-between gap-3 border-t px-4 py-3">
				<p className="text-muted-foreground truncate text-sm">{office.label}</p>
				<a
					href={googleMapExternalHref(lat, lng)}
					target="_blank"
					rel="noopener noreferrer"
					className="text-primary hover:text-primary/80 shrink-0 text-sm font-medium transition-colors"
				>
					Open in Maps
				</a>
			</div>
		</div>
	)
}

const organizationJsonLd = {
	"@context": "https://schema.org",
	"@type": "Organization",
	"name": "Quanby Solutions, Inc.",
	"alternateName": brand.shortName,
	"email": email.title,
	"sameAs": socialChannels.map(item => item.href),
	"contactPoint": offices.map(office => ({
		"@type": "ContactPoint",
		"contactType": office.label,
		"telephone": office.phone,
		"areaServed": office.label === "Las Vegas" ? "US" : "PH",
	})),
	"location": offices.map(office => ({
		"@type": "Place",
		"name": office.label,
		"address": { "@type": "PostalAddress", "streetAddress": office.address },
		"telephone": office.phone,
	})),
}

export function Contact() {
	const [selectedOfficeId, setSelectedOfficeId] = useState<(typeof offices)[number]["id"]>(
		offices[0].id
	)
	const selectedOffice = offices.find(office => office.id === selectedOfficeId) ?? offices[0]

	return (
		<section id="contact" className="relative overflow-hidden py-20 lg:py-28">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
			/>
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(2,26,74)]/6 to-[rgb(3,70,180)]/6" />
			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mb-12 max-w-2xl"
				>
					<h2 className="text-3xl font-bold tracking-tight lg:text-5xl">Lets Connect</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						Wether youre an individual looking to notarize a document, a business seeking a smarter
						way to manage notarization or an organization interested in enterprise solutions
						integrations, {brand.name} is here to help.
					</p>
					<a
						href={email.href}
						className="text-foreground hover:text-primary mt-6 inline-block text-2xl font-semibold tracking-tight transition-colors sm:text-3xl"
					>
						{email.title}
					</a>
				</MotionEffect>

				<div className="border-t pt-10">
					<p className="text-muted-foreground text-xs font-semibold tracking-[0.16em] uppercase">
						Channels
					</p>
					<ul className="mt-5 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
						{socialChannels.map(channel => (
							<li key={channel.id} className="border-t">
								<a
									href={channel.href}
									target="_blank"
									rel="noopener noreferrer"
									className="group hover:bg-muted/40 flex items-center gap-3 py-4 transition-colors"
								>
									<span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-md">
										<HugeiconsIcon
											icon={channel.icon}
											strokeWidth={2}
											className="size-4"
											aria-hidden
										/>
									</span>
									<span className="min-w-0">
										<span className="text-muted-foreground block text-xs font-medium tracking-wide uppercase">
											{channel.label}
										</span>
										<span className="group-hover:text-primary block truncate text-sm font-medium transition-colors">
											{channel.title}
										</span>
									</span>
								</a>
							</li>
						))}
					</ul>
				</div>

				<div className="mt-14 border-t pt-10">
					<p className="text-muted-foreground text-xs font-semibold tracking-[0.16em] uppercase">
						Offices
					</p>

					<div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
						<ul className="divide-y border-y" role="list">
							{offices.map(office => {
								const selected = office.id === selectedOffice.id
								return (
									<li
										key={office.id}
										className={cn(
											"flex gap-3 px-1 py-4 transition-colors",
											selected ? "bg-primary/5" : "hover:bg-muted/40"
										)}
									>
										<button
											type="button"
											onMouseEnter={() => setSelectedOfficeId(office.id)}
											onFocus={() => setSelectedOfficeId(office.id)}
											aria-pressed={selected}
											className="flex min-w-0 flex-1 gap-3 text-left"
										>
											<span
												className={cn(
													"mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md",
													selected
														? "bg-primary text-primary-foreground"
														: "bg-primary/10 text-primary"
												)}
											>
												<HugeiconsIcon
													icon={Location01Icon}
													strokeWidth={2}
													className="size-4"
													aria-hidden
												/>
											</span>
											<span className="min-w-0 flex-1">
												<span
													className={cn(
														"block text-sm font-semibold",
														selected ? "text-primary" : "text-foreground"
													)}
												>
													{office.label}
												</span>
												<span className="text-muted-foreground mt-1 block text-sm leading-snug">
													{office.address}
												</span>
											</span>
										</button>
										<a
											href={office.href}
											className="text-primary hover:text-primary/80 shrink-0 self-start pt-1 text-sm font-medium tabular-nums transition-colors"
										>
											{office.phone}
										</a>
									</li>
								)
							})}
						</ul>

						<OfficeLocationPanel office={selectedOffice} />
					</div>
				</div>
			</div>
		</section>
	)
}
