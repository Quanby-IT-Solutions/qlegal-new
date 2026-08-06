"use client"

import { MapsIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const MAIN_PHONE_DISPLAY = "+632 8696-0687"
const MAIN_PHONE_HREF = "tel:+63286960687"

const officeCards = [
	{
		icon: MapsIcon,
		label: "Main office",
		primary: "19F & 15/F Strata 2000, F. Ortigas Jr. Road, Ortigas Center, Pasig City, 1605 Philippines",
		secondary: "Phone: +632 8696-0687 | +632 8696-0988",
		href: MAIN_PHONE_HREF,
	},
	{
		icon: MapsIcon,
		label: "Visayas office (Iloilo)",
		primary: "G/F Gorriceta Building, #10 Guanco Street, Iloilo City, 5000 Philippines",
		secondary: "Phone: +6333 337 2401",
		href: "tel:+63333372401",
	},
	{
		icon: MapsIcon,
		label: "Mindanao office (Davao)",
		primary: "Viking Street, Doña Vicente Village, Davao City, 8000 Philippines",
		secondary: "Find us in Davao City",
		href: "https://maps.google.com/?q=Viking+Street+Do%C3%B1a+Vicente+Village+Davao+City",
	},
] as const

function ContactCardLink({
	card,
	index,
}: {
	card: (typeof officeCards)[number]
	index: number
}) {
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
					"hover:border-primary/45 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_color-mix(in_srgb,var(--brand-royal)_55%,transparent)]",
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
						Contact Gorriceta Offices
					</h2>
					<p className="text-muted-foreground mt-4 text-lg leading-relaxed">
						Call us today, leave a message, email or find your nearest office below.
					</p>
					<a
						href={MAIN_PHONE_HREF}
						className="text-primary mt-4 inline-block text-xl font-bold tracking-tight hover:underline"
					>
						{MAIN_PHONE_DISPLAY}
					</a>
				</MotionEffect>

				<div className="mt-12">
					<p className="text-muted-foreground mb-4 text-xs font-semibold tracking-[0.16em] uppercase">
						Contact and location
					</p>
					<div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
						{officeCards.map((card, index) => (
							<ContactCardLink key={card.label} card={card} index={index} />
						))}
					</div>
				</div>
			</div>
		</section>
	)
}
