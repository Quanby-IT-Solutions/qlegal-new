"use client"

import { useEffect } from "react"
import * as Sentry from "@sentry/nextjs"

/**
 * Replaces the root layout when it (or its template) throws, so it must render its
 * own <html>/<body> and cannot use global styles, fonts, or themed components.
 * Kept brand-neutral: this build serves both Quanby Legal and NotarioPH.
 */
export default function GlobalError({
	error,
	retry,
}: {
	error: Error & { digest?: string }
	retry: () => void
}) {
	useEffect(() => {
		Sentry.captureException(error)
	}, [error])

	return (
		<html lang="en">
			<body
				style={{
					display: "flex",
					minHeight: "100vh",
					alignItems: "center",
					justifyContent: "center",
					fontFamily: "system-ui, sans-serif",
					margin: 0,
				}}
			>
				<div style={{ textAlign: "center", padding: "2rem" }}>
					<h1 style={{ fontSize: "1.25rem", marginBottom: "0.5rem" }}>Something went wrong</h1>
					<p style={{ color: "#666", marginBottom: "1.5rem" }}>
						An unexpected error occurred. Our team has been notified.
					</p>
					<button
						onClick={() => retry()}
						style={{
							padding: "0.5rem 1.25rem",
							borderRadius: "0.375rem",
							border: "1px solid #ccc",
							background: "transparent",
							cursor: "pointer",
							font: "inherit",
						}}
					>
						Try again
					</button>
				</div>
			</body>
		</html>
	)
}
