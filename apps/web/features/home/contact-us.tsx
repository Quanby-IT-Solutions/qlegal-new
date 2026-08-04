"use client"

import {
	Briefcase01Icon,
	Mail01Icon,
	MapsIcon,
	Message01FreeIcons,
	Video01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const channelCards = [
	{
		icon: Mail01Icon,
		label: "Email",
		primary: "inquiries@quanbyit.com",
		secondary: "Product demos, support, proposals, and partnership inquiries.",
		href: "mailto:inquiries@quanbyit.com",
	},
	{
		icon: Video01Icon,
		label: "YouTube",
		primary: "@QuanbySolutions",
		secondary: "Watch product videos, demos, and official Quanby updates.",
		href: "https://www.youtube.com/@QuanbySolutions",
	},
	{
		icon: Message01FreeIcons,
		label: "Facebook",
		primary: "Quanby Solutions Inc.",
		secondary: "Message the team and follow official announcements.",
		href: "https://www.facebook.com/quanbysolutions",
	},
	{
		icon: Briefcase01Icon,
		label: "LinkedIn",
		primary: "Quanby Solutions Inc.",
		secondary: "Company updates, partnerships, and professional announcements.",
		href: "https://www.linkedin.com/company/quanby-solutions-inc",
	},
] as const

const officeCards = [
	{
		icon: MapsIcon,
		label: "Metro Manila",
		primary: "+63 917 178 1290",
		secondary:
			"7F The Camden Place, 2692 Dominga Street, Malate, Manila, 1004 Metro Manila, Philippines",
		href: "tel:+639171781290",
	},
	{
		icon: MapsIcon,
		label: "Quezon City",
		primary: "+63 917 178 1391",
		secondary:
			"Karlmed Bldg GF, 46 Sct. Madriñan St, Diliman, Quezon City, 1103 Metro Manila, Philippines",
		href: "tel:+639171781391",
	},
	{
		icon: MapsIcon,
		label: "Legazpi",
		primary: "+63 52 201 1127",
		secondary: "4F DOSC Bldg, Landco Kapantawan, Legazpi City, 4500 Albay, Philippines",
		href: "tel:+63522011127",
	},
	{
		icon: MapsIcon,
		label: "Las Vegas",
		primary: "+1 775 242 4442",
		secondary: "732 S 6th St. Ste R, Las Vegas, NV 89101 USA",
		href: "tel:+17752424442",
	},
] as const

type ContactCard = (typeof channelCards)[number] | (typeof officeCards)[number]

function ContactCardLink({ card, index }: { card: ContactCard; index: number }) {
	const external = card.href.startsWith("http")

	return (
		<MotionEffect
			inView
			fade
			slide={{ direction: "up", offset: 16 }}
			delay={0.04 * index}
			transition={{ duration: 0.4 }}
			className="h-full"
		>
			<a
				href={card.href}
				target={external ? "_blank" : undefined}
				rel={external ? "noopener noreferrer" : undefined}
				className={cn(
					"group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--brand-royal)_18%,transparent)]",
					"bg-background/95 p-6 shadow-[0_10px_30px_-18px_color-mix(in_srgb,var(--brand-royal)_45%,transparent)]",
					"transition-[border-color,box-shadow,transform] duration-200",
					"hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-[0_18px_40px_-20px_color-mix(in_srgb,var(--brand-royal)_55%,transparent)]",
					"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
				)}
			>
				<span aria-hidden className="bg-primary absolute inset-x-0 top-0 h-1" />
				<div className="bg-primary/10 text-primary mb-4 flex size-11 items-center justify-center rounded-full">
					<HugeiconsIcon icon={card.icon} className="size-5" strokeWidth={2} />
				</div>
				<p className="text-primary text-[0.7rem] font-semibold tracking-[0.14em] uppercase">
					{card.label}
				</p>
				<p className="text-foreground group-hover:text-primary mt-2 text-xl font-bold tracking-tight wrap-break-word transition-colors">
					{card.primary}
				</p>
				<p className="text-muted-foreground mt-3 flex-1 text-sm leading-relaxed">
					{card.secondary}
				</p>
			</a>
		</MotionEffect>
	)
}

function ContactCardGrid({
	title,
	cards,
	startIndex = 0,
}: {
	title: string
	cards: readonly ContactCard[]
	startIndex?: number
}) {
	return (
		<div className="mt-12">
			<p className="text-muted-foreground mb-4 text-xs font-semibold tracking-[0.16em] uppercase">
				{title}
			</p>
			<div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:gap-5">
				{cards.map((card, index) => (
					<ContactCardLink key={card.label} card={card} index={startIndex + index} />
				))}
			</div>
		</div>
	)
}

export function ContactUs() {
	return (
		<section id="contact" className="relative overflow-hidden py-20 lg:py-28">
			<div className="from-primary/8 via-background absolute inset-0 bg-linear-to-t to-transparent dark:from-[var(--brand-royal)]/10" />
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto max-w-2xl text-center"
				>
					<p className="text-primary mb-3 text-sm font-semibold tracking-wide uppercase">
						Contact us
					</p>
					<h2 className="text-3xl font-bold tracking-tight lg:text-5xl">
						Questions about NotarioPH?
					</h2>
					<p className="text-muted-foreground mt-4 text-lg leading-relaxed">
						Reach Quanby Solutions for demos, support, partnerships, or office inquiries. We
						typically respond within one business day.
					</p>
				</MotionEffect>

				<ContactCardGrid title="Reach the team" cards={channelCards} />
				<ContactCardGrid title="Offices" cards={officeCards} startIndex={channelCards.length} />
			</div>
		</section>
	)
}
