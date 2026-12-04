"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

import { useIsMobile } from "@/core/hooks/use-mobile"

/** Below md, toasts sit at the top, clear of the status bar / notch. */
const MOBILE_TOAST_OFFSET = { top: "calc(env(safe-area-inset-top, 0px) + 12px)" }

function SuccessIcon(props: React.ComponentProps<"svg">) {
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
			<path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
		</svg>
	)
}

function InfoIcon(props: React.ComponentProps<"svg">) {
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 10v6" strokeLinecap="round" />
			<path d="M12 7h.01" strokeLinecap="round" />
		</svg>
	)
}

function WarningIcon(props: React.ComponentProps<"svg">) {
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
			<path d="m12 3 10 18H2L12 3Z" strokeLinejoin="round" />
			<path d="M12 9v5" strokeLinecap="round" />
			<path d="M12 17h.01" strokeLinecap="round" />
		</svg>
	)
}

function ErrorIcon(props: React.ComponentProps<"svg">) {
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
			<circle cx="12" cy="12" r="9" />
			<path d="m15 9-6 6" strokeLinecap="round" />
			<path d="m9 9 6 6" strokeLinecap="round" />
		</svg>
	)
}

function LoadingIcon(props: React.ComponentProps<"svg">) {
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
			<path d="M21 12a9 9 0 1 1-6.2-8.6" strokeLinecap="round" />
		</svg>
	)
}

const Toaster = ({ ...props }: ToasterProps) => {
	const { theme = "system" } = useTheme()
	const isMobile = useIsMobile()

	return (
		<Sonner
			theme={theme as ToasterProps["theme"]}
			className="toaster group"
			position={isMobile ? "top-center" : undefined}
			offset={isMobile ? MOBILE_TOAST_OFFSET : undefined}
			mobileOffset={isMobile ? MOBILE_TOAST_OFFSET : undefined}
			icons={{
				success: <SuccessIcon className="size-4" aria-hidden="true" />,
				info: <InfoIcon className="size-4" aria-hidden="true" />,
				warning: <WarningIcon className="size-4" aria-hidden="true" />,
				error: <ErrorIcon className="size-4" aria-hidden="true" />,
				loading: <LoadingIcon className="size-4 animate-spin" aria-hidden="true" />,
			}}
			style={
				{
					"--normal-bg": "var(--popover)",
					"--normal-text": "var(--popover-foreground)",
					"--normal-border": "var(--border)",
					"--border-radius": "var(--radius)",
				} as React.CSSProperties
			}
			toastOptions={{
				classNames: {
					toast: "cn-toast",
				},
			}}
			{...props}
		/>
	)
}

export { Toaster }
