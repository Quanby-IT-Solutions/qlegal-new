"use client"

import { useEffect, useMemo, useState } from "react"
import Image from "next/image"

import { brand } from "@/core/brand/brand"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Carousel,
	CarouselContent,
	CarouselItem,
	type CarouselApi,
} from "@/core/components/ui/carousel"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import { enpCampaigns, type CampaignService } from "@/features/home/lib/enp-campaigns"
import { QuanbyLegalAttribution } from "@/features/home/quanby-legal-attribution"

export function EnpCampaignShowcase() {
	return (
		<section
			id="help-paths"
			aria-labelledby="help-paths-title"
			className="overflow-hidden border-t border-[var(--brand-navy)]/8 py-12 sm:py-16 lg:py-20 dark:border-white/8"
		>
			<div className="mx-auto mb-10 max-w-4xl px-6 text-center sm:mb-12">
				<h2
					id="help-paths-title"
					className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl md:text-4xl dark:text-white"
				>
					<span>How Can {brand.shortName}</span>
					<QuanbyLegalAttribution className="h-10 w-auto sm:h-11 md:h-12" />
					<span>Help You?</span>
				</h2>
			</div>
			<Tabs
				defaultValue="notarization"
				className="mx-auto w-full max-w-[1280px] gap-3 sm:px-4 lg:px-6"
			>
				<div className="px-6 lg:w-[60%] lg:px-0">
					<TabsList
						aria-label="Choose a service"
						className="mx-auto flex h-12 w-full max-w-md rounded-full border bg-white p-1 dark:bg-white/5"
					>
						<TabsTrigger
							value="notarization"
							className="rounded-full px-4 py-2 transition-colors duration-300 ease-out data-active:bg-[var(--brand-royal)] data-active:text-white motion-reduce:transition-none"
						>
							Notarization
						</TabsTrigger>
						<TabsTrigger
							value="consultation"
							className="rounded-full px-4 py-2 transition-colors duration-300 ease-out data-active:bg-[var(--brand-royal)] data-active:text-white motion-reduce:transition-none"
						>
							Consultation
						</TabsTrigger>
					</TabsList>
				</div>
				{(["notarization", "consultation"] as const).map(service => (
					<TabsContent
						key={service}
						value={service}
						className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-out motion-reduce:animate-none"
					>
						<CampaignServicePanel service={service} />
					</TabsContent>
				))}
			</Tabs>
		</section>
	)
}

function CampaignServicePanel({ service }: { service: CampaignService }) {
	const slides = useMemo(
		() => enpCampaigns.filter(campaign => campaign.services.includes(service)),
		[service]
	)
	const [api, setApi] = useState<CarouselApi>()
	const [selectedIndex, setSelectedIndex] = useState(0)
	const [hovered, setHovered] = useState(false)
	const [focused, setFocused] = useState(false)
	const selected = slides[selectedIndex] ?? slides[0]
	const selectedHref = selected ? selected[`${service}Href`] : undefined
	const previousIndex = (selectedIndex + slides.length - 1) % slides.length
	const nextIndex = (selectedIndex + 1) % slides.length
	const serviceLabel = service === "notarization" ? "notarization" : "legal consultation"

	useEffect(() => {
		if (!api || slides.length < 2) return
		let timer: number | undefined
		const schedule = () => {
			window.clearTimeout(timer)
			if (!hovered && !focused) timer = window.setTimeout(() => api.scrollNext(), 5_000)
		}
		const syncSelected = () => {
			setSelectedIndex(api.selectedScrollSnap())
			schedule()
		}
		syncSelected()
		api.on("select", syncSelected)
		api.on("reInit", syncSelected)
		api.on("pointerUp", schedule)
		return () => {
			window.clearTimeout(timer)
			api.off("select", syncSelected)
			api.off("reInit", syncSelected)
			api.off("pointerUp", schedule)
		}
	}, [api, hovered, focused, slides.length])

	return (
		<div
			className="grid items-center gap-6 lg:grid-cols-[1.5fr_1fr] lg:gap-10"
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			onFocusCapture={() => setFocused(true)}
			onBlurCapture={event => {
				if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
			}}
		>
			<div className="min-w-0">
				{slides.length ? (
					<Carousel
						setApi={setApi}
						opts={{ loop: slides.length > 1, align: "center" }}
						aria-label={`Featured professionals for ${serviceLabel}`}
						className="cursor-grab active:cursor-grabbing"
					>
						<CarouselContent className="ml-0 items-center py-5">
							{slides.map((campaign, index) => {
								const position =
									index === selectedIndex
										? "active"
										: index === previousIndex
											? "previous"
											: index === nextIndex
												? "next"
												: "offstage"
								return (
									<CarouselItem
										key={campaign.src}
										className="basis-[72%] pl-0 sm:basis-[60%] lg:basis-[55%]"
									>
										<a
											href={campaign[`${service}Href`]}
											target="_blank"
											rel="noopener noreferrer"
											draggable={false}
											data-campaign-position={position}
											aria-hidden={position === "offstage" ? true : undefined}
											tabIndex={position === "offstage" ? -1 : undefined}
											aria-label={`Connect with ${campaign.name} for ${serviceLabel}`}
											className={cn(
												"relative block cursor-grab overflow-hidden rounded-2xl border bg-white shadow-lg transition-[scale,translate,opacity,filter] duration-500 focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-[var(--brand-royal)] active:cursor-grabbing motion-reduce:transition-none",
												position === "active"
													? "z-20 scale-100 opacity-100"
													: "scale-[0.16] opacity-35 blur-[2px] sm:scale-[0.3] lg:scale-[0.36]",
												position === "previous" &&
													"translate-x-[41%] sm:translate-x-[33%] lg:translate-x-[30%]",
												position === "next" &&
													"-translate-x-[41%] sm:-translate-x-[33%] lg:-translate-x-[30%]",
												position === "offstage" && "pointer-events-none opacity-0"
											)}
										>
											<Image
												src={campaign.src}
												alt={`${campaign.name} — ${brand.shortName} professional campaign poster`}
												width={campaign.width}
												height={campaign.height}
												loading={position === "offstage" ? "lazy" : "eager"}
												sizes="(max-width: 639px) 72vw, (max-width: 1023px) 60vw, 407px"
												draggable={false}
												className="aspect-square h-auto w-full object-contain select-none"
											/>
										</a>
									</CarouselItem>
								)
							})}
						</CarouselContent>
					</Carousel>
				) : (
					<p className="text-muted-foreground px-6 py-16 text-center">
						No featured professionals are currently available for this service.
					</p>
				)}
			</div>
			<div className="px-6 lg:pr-0 lg:pl-0">
				<h3 className="text-2xl font-bold tracking-tight text-[var(--brand-navy)] sm:text-3xl dark:text-white">
					{service === "notarization"
						? "Connect with an electronic notary"
						: "Connect with a lawyer"}
				</h3>
				<p className="mt-4 text-base leading-relaxed text-[var(--brand-navy)]/80 sm:text-lg dark:text-white/75">
					{service === "notarization"
						? "Choose a featured electronic notary to discuss your document and arrange your notarization."
						: "Choose a featured lawyer to discuss your legal concerns and arrange an online consultation."}{" "}
					Sign in or create an account to connect with your selected professional.
				</p>
				<p className="mt-3 text-sm leading-relaxed text-[var(--brand-navy)]/65 dark:text-white/65">
					Scan a poster&apos;s QR code to message that professional, or click the poster or button
					to start {serviceLabel}.
				</p>
				{selected && selectedHref ? (
					<a
						href={selectedHref}
						target="_blank"
						rel="noopener noreferrer"
						className={cn(
							buttonVariants({ size: "lg" }),
							"mt-7 h-auto min-h-12 max-w-full px-6 py-3 text-center whitespace-normal"
						)}
					>
						Connect with {selected.name}
					</a>
				) : null}
			</div>
		</div>
	)
}
