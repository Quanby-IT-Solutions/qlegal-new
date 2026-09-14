import { ImageResponse } from "next/og"

import { LANDING_BRAND } from "@/features/home/lib/landing-brand"

export const runtime = "edge"
export const alt = "NotarioPH by QLegal: Electronic notarization in the Philippines"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpenGraphImage() {
	return new ImageResponse(
		(
			<div
				style={{
					height: "100%",
					width: "100%",
					display: "flex",
					flexDirection: "column",
					justifyContent: "space-between",
					padding: "64px 72px",
					background: `linear-gradient(145deg, #eef4ff 0%, #ffffff 48%, #f7f9fc 100%)`,
					fontFamily: "system-ui, sans-serif",
				}}
			>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						fontSize: 42,
						fontWeight: 700,
						letterSpacing: "-0.03em",
						color: LANDING_BRAND.colors.navy,
					}}
				>
					<span>Notario</span>
					<span style={{ color: LANDING_BRAND.colors.red }}>PH</span>
				</div>
				<div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 920 }}>
					<div
						style={{
							fontSize: 58,
							fontWeight: 700,
							lineHeight: 1.1,
							letterSpacing: "-0.03em",
							color: LANDING_BRAND.colors.navy,
						}}
					>
						Get Your Document Notarized Online
					</div>
					<div
						style={{
							fontSize: 28,
							lineHeight: 1.35,
							color: "#3A3F4B",
							maxWidth: 860,
						}}
					>
						Supreme Court–aligned electronic notarization anywhere in the Philippines.
					</div>
				</div>
				<div
					style={{
						display: "flex",
						fontSize: 22,
						fontWeight: 600,
						color: LANDING_BRAND.colors.royal,
					}}
				>
					Trusted. Secure. Accessible.
				</div>
			</div>
		),
		{ ...size }
	)
}
