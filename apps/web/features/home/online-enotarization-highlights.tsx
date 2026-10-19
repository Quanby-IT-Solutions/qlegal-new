"use client"

import { UserGroupIcon, Video01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { MotionEffect } from "@/features/home/ui/motion-effect"

const highlights = [
	{
		icon: Video01Icon,
		title: "IEN & REN Services",
		description:
			"Run in-person and remote electronic notarization with meeting, signing, and review workflows in one place.",
	},
	{
		icon: UserGroupIcon,
		title: "Client & Business Workspace",
		description:
			"Separate client and business workflows keep appointments, documents, recordings, and signed files organized.",
	},
] as const

export function OnlineEnotarizationHighlights() {
	return (
		<section
			className="relative overflow-hidden py-16 lg:py-24"
			aria-labelledby="online-enotarization-title"
		>
			<div className="relative z-10 mx-auto max-w-7xl px-6 min-[1920px]:max-w-[112rem] min-[1920px]:px-28 min-[2560px]:max-w-[min(160rem,92vw)] min-[2560px]:px-32 sm:px-10 lg:px-14 xl:max-w-[88rem] xl:px-20 2xl:max-w-[100rem] 2xl:px-24">
				<MotionEffect
					inView
					fade
					slide={{ direction: "up", offset: 24 }}
					transition={{ duration: 0.5 }}
					className="mx-auto mb-10 max-w-3xl text-center lg:mb-12"
				>
					<h2
						id="online-enotarization-title"
						className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl"
					>
						Online Electronic Notarization in the Philippines
					</h2>
					<p className="text-muted-foreground mt-4 text-lg">
						A practical platform for notarization operations, from client intake to final signed
						document access.
					</p>
				</MotionEffect>

				<div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-2">
					{highlights.map((item, index) => (
						<MotionEffect
							key={item.title}
							inView
							fade
							slide={{ direction: "up", offset: 20 }}
							delay={index * 0.05}
							transition={{ duration: 0.45 }}
							className="border-border/70 bg-background rounded-xl border p-6 shadow-sm"
						>
							<div className="bg-primary/10 text-primary mb-4 flex size-10 items-center justify-center rounded-lg">
								<HugeiconsIcon icon={item.icon} strokeWidth={2} className="size-5" aria-hidden />
							</div>
							<h3 className="text-lg font-semibold tracking-tight">{item.title}</h3>
							<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
								{item.description}
							</p>
						</MotionEffect>
					))}
				</div>
			</div>
		</section>
	)
}
