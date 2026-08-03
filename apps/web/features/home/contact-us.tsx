"use client"

import { Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { MotionEffect } from "@/features/home/ui/motion-effect"

const CONTACT_EMAIL = "hr@quanbyit.com"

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
						Reach our team for partnerships, hiring, or platform inquiries. We typically respond
						within one business day.
					</p>
					<a
						href={`mailto:${CONTACT_EMAIL}`}
						className={cn(
							buttonVariants({ size: "lg" }),
							"mt-8 inline-flex gap-2 font-semibold"
						)}
					>
						<HugeiconsIcon icon={Mail01Icon} className="size-5" strokeWidth={2} />
						{CONTACT_EMAIL}
					</a>
				</MotionEffect>
			</div>
		</section>
	)
}
