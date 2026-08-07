"use client"

import {
	Briefcase01Icon,
	BubbleChatIcon,
	Location01Icon,
	Mail01Icon,
	PlayCircleIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

const contactItems = [
	{
		id: "email",
		icon: Mail01Icon,
		label: "Email",
		title: "inquiries@quanbyit.com",
		description: "Product demos, support, proposals, and partnership inquiries.",
		href: "mailto:inquiries@quanbyit.com",
	},
	{
		id: "youtube",
		icon: PlayCircleIcon,
		label: "YouTube",
		title: "@QuanbySolutions",
		description: "Watch product videos, demos, and official Quanby updates.",
		href: "https://www.youtube.com/@QuanbySolutions",
	},
	{
		id: "facebook-quanby-solutions",
		icon: BubbleChatIcon,
		label: "Facebook",
		title: "Quanby Solutions Inc.",
		description: "Message the team and follow official announcements.",
		href: "https://www.facebook.com/quanbysolutionsinc",
	},
	{
		id: "facebook-quanby-legal",
		icon: BubbleChatIcon,
		label: "Facebook",
		title: "Quanby Legal",
		description:
			"Follow Quanby Legal for product news, notarization updates, and Legazpi announcements.",
		href: "https://www.facebook.com/profile.php?id=61575593270836",
	},
	{
		id: "linkedin",
		icon: Briefcase01Icon,
		label: "LinkedIn",
		title: "Quanby Solutions Inc.",
		description: "Company updates, partnerships, and professional announcements.",
		href: "https://www.linkedin.com/company/quanby-solutions",
	},
	{
		id: "metro-manila",
		icon: Location01Icon,
		label: "Metro Manila",
		title: "+63 917 178 1290",
		description:
			"7F The Camden Place 2692 Dominga Street, Malate, Manila, 1004 Metro Manila, Philippines.",
		href: "tel:+639171781290",
	},
	{
		id: "quezon-city",
		icon: Location01Icon,
		label: "Quezon City",
		title: "+63 917 178 1391",
		description:
			"Karlmed Bldg GF 46 Sct. Madriñan St, Diliman, Quezon City, 1103 Metro Manila, Philippines.",
		href: "tel:+639171781391",
	},
	{
		id: "legazpi",
		icon: Location01Icon,
		label: "Legazpi",
		title: "+63 52 201 1127",
		description: "4F DOSC Bldg, Landco Kapantawan, Legazpi City, 4500 Albay, Philippines.",
		href: "tel:+63522011127",
	},
	{
		id: "las-vegas",
		icon: Location01Icon,
		label: "Las Vegas",
		title: "+1 775 242 4442",
		description: "732 S 6th St. Ste R Las Vegas, NV 89101 USA.",
		href: "tel:+17752424442",
	},
]

/** Office locations, derived from the contact cards above so the two never drift apart. */
const offices = contactItems.filter(item => item.icon === Location01Icon)

const organizationJsonLd = {
	"@context": "https://schema.org",
	"@type": "Organization",
	"name": "Quanby Solutions Inc.",
	"alternateName": "Quanby Legal",
	"email": "inquiries@quanbyit.com",
	"sameAs": contactItems.filter(item => item.href.startsWith("http")).map(item => item.href),
	"contactPoint": offices.map(office => ({
		"@type": "ContactPoint",
		"contactType": office.label,
		"telephone": office.title,
		"areaServed": office.label === "Las Vegas" ? "US" : "PH",
	})),
	"location": offices.map(office => ({
		"@type": "Place",
		"name": office.label,
		"address": { "@type": "PostalAddress", "streetAddress": office.description },
		"telephone": office.title,
	})),
}

export function Contact() {
	return (
		<section id="contact" className="relative overflow-hidden py-20 lg:py-28">
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
			/>
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/6 to-[rgb(233,30,140)]/6" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<h2 className="text-3xl font-bold tracking-tight lg:text-5xl">Contact us</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						Reach Quanby Solutions Inc. for demos, support, partnerships, and office inquiries.
					</p>
				</MotionEffect>

				<div className="grid gap-4 sm:grid-cols-2">
					{contactItems.map((item, index) => {
						const external = item.href.startsWith("http")
						return (
							<MotionEffect
								key={item.id}
								inView
								fade
								slide={{ direction: "up", offset: 16 }}
								transition={{ duration: 0.45, delay: Math.min(index * 0.04, 0.24) }}
							>
								<a
									href={item.href}
									{...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
									className="bg-background/90 hover:border-primary/40 group relative block overflow-hidden rounded-2xl border p-5 shadow-sm transition-colors"
								>
									<span className="bg-primary absolute top-0 left-5 h-1 w-10 rounded-b-full" />
									<div className="bg-primary/10 text-primary mb-4 flex size-10 items-center justify-center rounded-lg">
										<HugeiconsIcon icon={item.icon} strokeWidth={2} className="size-5" />
									</div>
									<p className="text-primary text-xs font-semibold tracking-[0.16em] uppercase">
										{item.label}
									</p>
									<h3 className="group-hover:text-primary mt-1 text-lg font-semibold break-words">
										{item.title}
									</h3>
									<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
										{item.description}
									</p>
								</a>
							</MotionEffect>
						)
					})}
				</div>
			</div>
		</section>
	)
}
