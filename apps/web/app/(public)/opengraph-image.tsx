import { ImageResponse } from "next/og"

import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

export const alt = `${LANDING_BRAND.name} — 24/7 electronic notarization in the Philippines`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const { navy, royal, red } = LANDING_BRAND.colors

export default async function OpengraphImage() {
	return new ImageResponse(
		<div
			style={{
				width: "100%",
				height: "100%",
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				background: "#ffffff",
				padding: "72px 80px",
				fontFamily: "sans-serif",
			}}
		>
			<div
				style={{
					position: "absolute",
					top: 0,
					left: 0,
					right: 0,
					height: 12,
					background: `linear-gradient(90deg, ${navy} 0%, ${royal} 100%)`,
				}}
			/>

			<div style={{ display: "flex", alignItems: "center", gap: 16 }}>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						width: 56,
						height: 56,
						borderRadius: 14,
						background: `linear-gradient(135deg, ${navy} 0%, ${royal} 100%)`,
						color: "#ffffff",
						fontSize: 30,
						fontWeight: 700,
					}}
				>
					Q
				</div>
				<div style={{ display: "flex", fontSize: 32, fontWeight: 600, color: navy }}>
					Quanby
					<span style={{ color: red, marginLeft: 8 }}>Legal</span>
				</div>
			</div>

			<div style={{ display: "flex", flexDirection: "column" }}>
				<div
					style={{
						display: "flex",
						fontSize: 78,
						fontWeight: 700,
						lineHeight: 1.05,
						letterSpacing: "-0.02em",
						color: navy,
					}}
				>
					24/7 electronic notarization
				</div>
				<div
					style={{
						display: "flex",
						marginTop: 12,
						fontSize: 78,
						fontWeight: 700,
						lineHeight: 1.05,
						letterSpacing: "-0.02em",
						background: `linear-gradient(90deg, ${navy} 0%, ${royal} 100%)`,
						backgroundClip: "text",
						color: "transparent",
					}}
				>
					Anytime, Anywhere within the Philippines
				</div>
				<div style={{ display: "flex", marginTop: 28, fontSize: 30, color: "#52525b" }}>
					Supreme Court–accredited ENF · Secure · Trusted
				</div>
			</div>

			<div style={{ display: "flex", alignItems: "center", gap: 14 }}>
				<div
					style={{
						display: "flex",
						padding: "10px 22px",
						borderRadius: 999,
						background: `linear-gradient(135deg, ${navy} 0%, ${royal} 100%)`,
						color: "#ffffff",
						fontSize: 26,
						fontWeight: 600,
					}}
				>
					Get started free
				</div>
				<div style={{ display: "flex", fontSize: 24, color: "#71717a" }}>
					No credit card required
				</div>
			</div>
		</div>,
		size
	)
}
