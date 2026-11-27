"use client"

/**
 * Hero atmosphere: soft graph-paper grid + blue→white wash.
 * Paints with the first frame so the landing canvas is never a blank navy flash.
 */
export function HeroAtmosphere() {
	return (
		<div
			className="pointer-events-none absolute inset-0 overflow-hidden"
			aria-hidden
			data-hero-atmosphere
		>
			{/* Blue → white gradient (dark: midnight → royal wash) */}
			<div
				className="absolute inset-0 dark:hidden"
				style={{
					backgroundImage:
						"linear-gradient(165deg, color-mix(in srgb, var(--brand-royal) 16%, #eef4ff) 0%, color-mix(in srgb, var(--brand-royal) 8%, #f7f9fc) 42%, #ffffff 100%)",
				}}
			/>
			<div
				className="absolute inset-0 hidden dark:block"
				style={{
					backgroundImage:
						"linear-gradient(165deg, color-mix(in srgb, var(--brand-royal) 22%, var(--brand-midnight)) 0%, var(--brand-midnight-muted) 48%, var(--brand-midnight) 100%)",
				}}
			/>

			{/* Gridlines only in bottom-left + upper-right — clear of the orbit */}
			<div className="absolute inset-0">
				{/* Bottom-left corner */}
				<div
					className="absolute inset-0 opacity-[0.5] dark:opacity-[0.26]"
					style={{
						backgroundImage:
							"linear-gradient(to right, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px)",
						backgroundSize: "32px 32px",
						maskImage:
							"radial-gradient(ellipse 58% 52% at 0% 100%, #000 0%, #000 28%, transparent 72%)",
						WebkitMaskImage:
							"radial-gradient(ellipse 58% 52% at 0% 100%, #000 0%, #000 28%, transparent 72%)",
					}}
				/>
				{/* Upper-right corner */}
				<div
					className="absolute inset-0 opacity-[0.5] dark:opacity-[0.26]"
					style={{
						backgroundImage:
							"linear-gradient(to right, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--brand-royal) 18%, transparent) 1px, transparent 1px)",
						backgroundSize: "32px 32px",
						maskImage:
							"radial-gradient(ellipse 52% 48% at 100% 0%, #000 0%, #000 26%, transparent 70%)",
						WebkitMaskImage:
							"radial-gradient(ellipse 52% 48% at 100% 0%, #000 0%, #000 26%, transparent 70%)",
					}}
				/>
			</div>
		</div>
	)
}
