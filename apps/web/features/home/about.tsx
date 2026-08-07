"use client"

import { MotionEffect } from "@/features/home/ui/motion-effect"

export function About() {
	return (
		<section id="about" className="relative isolate overflow-hidden py-20 lg:py-28">
			<div className="via-background absolute inset-0 bg-linear-to-br from-[rgb(91,26,128)]/8 to-[rgb(233,30,140)]/8" />
			<div className="relative z-10 mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
				>
					<p className="text-primary mb-4 text-xs font-semibold tracking-[0.16em] uppercase">
						About Quanby Legal
					</p>
					<h2 className="text-3xl leading-[1.1] font-bold tracking-tight lg:text-5xl">
						Electronic notarization built for{" "}
						<span className="bg-linear-to-r from-[rgb(91,26,128)] to-[rgb(233,30,140)] bg-clip-text text-transparent">
							trust
						</span>
						, from the ground up.
					</h2>
					<p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg">
						Quanby Legal is Quanby Solutions Inc.&apos;s electronic notarization platform for the
						Philippines. We built it around one idea: a notarial act performed online should carry
						the same trust as one performed in person — verified identity, a live commissioned
						notary, and a sealed record that holds up under scrutiny.
					</p>
				</MotionEffect>
			</div>
		</section>
	)
}
