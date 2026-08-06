import { ImageResponse } from "next/og"

export const alt = "Quanby Legal — 24/7 electronic notarization in the Philippines"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/** Brand gradient stops, matching the landing hero. */
const PURPLE = "rgb(91,26,128)"
const PINK = "rgb(233,30,140)"

export default async function OpengraphImage() {
	return new ImageResponse(
		(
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
						background: `linear-gradient(90deg, ${PURPLE} 0%, ${PINK} 100%)`,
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
							background: `linear-gradient(135deg, ${PURPLE} 0%, ${PINK} 100%)`,
							color: "#ffffff",
							fontSize: 30,
							fontWeight: 700,
						}}
					>
						Q
					</div>
					<div style={{ fontSize: 32, fontWeight: 600, color: "#18181b" }}>Quanby Legal</div>
				</div>

				<div style={{ display: "flex", flexDirection: "column" }}>
					<div
						style={{
							display: "flex",
							fontSize: 78,
							fontWeight: 700,
							lineHeight: 1.05,
							letterSpacing: "-0.02em",
							color: "#18181b",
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
							background: `linear-gradient(90deg, ${PURPLE} 0%, ${PINK} 100%)`,
							backgroundClip: "text",
							color: "transparent",
						}}
					>
						anywhere in the Philippines
					</div>
					<div style={{ display: "flex", marginTop: 28, fontSize: 30, color: "#52525b" }}>
						Supreme Court–aligned workflows · DICT National PKI
					</div>
				</div>

				<div style={{ display: "flex", alignItems: "center", gap: 14 }}>
					<div
						style={{
							display: "flex",
							padding: "10px 22px",
							borderRadius: 999,
							background: `linear-gradient(135deg, ${PURPLE} 0%, ${PINK} 100%)`,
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
			</div>
		),
		size
	)
}
