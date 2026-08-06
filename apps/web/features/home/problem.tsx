"use client"

import { Car01Icon, PrinterIcon, SearchVisualIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

/**
 * Names the pain before "How it works" presents the fix, so the four steps read as relief
 * rather than instructions. No figures are quoted — these are recognisable frustrations,
 * not measured claims.
 */
const problems = [
	{
		icon: Car01Icon,
		title: "You lose half a day to it",
		description:
			"Track down a notary, take time off, travel across town — then hope they are in and free when you arrive.",
	},
	{
		icon: PrinterIcon,
		title: "Paper makes it worse",
		description:
			"Print, sign, scan, courier, repeat. One wrong detail and the whole round trip starts again.",
	},
	{
		icon: SearchVisualIcon,
		title: "Then you cannot prove it",
		description:
			"You are left holding a stamped copy with no practical way to show, later, exactly who signed it and when.",
	},
]

export function Problem() {
	return (
		<section className="relative overflow-hidden py-20 lg:py-28">
			<div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-12 max-w-3xl text-center"
				>
					<p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
						The old way
					</p>
					<h2 className="mt-3 text-3xl font-bold tracking-tight lg:text-5xl">
						Getting one document notarized shouldn&apos;t cost you a day
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						For most people the document is the easy part. Everything around it is the problem.
					</p>
				</MotionEffect>

				<div className="grid gap-5 md:grid-cols-3">
					{problems.map((problem, index) => (
						<MotionEffect
							key={problem.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.06}
							transition={{ duration: 0.45 }}
							className="border-border/70 bg-muted/30 rounded-lg border border-dashed p-6"
						>
							<div className="text-muted-foreground mb-4 flex size-11 items-center justify-center rounded-lg border border-dashed">
								<HugeiconsIcon icon={problem.icon} strokeWidth={2} className="size-5" aria-hidden />
							</div>
							<h3 className="text-lg font-semibold">{problem.title}</h3>
							<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
								{problem.description}
							</p>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
