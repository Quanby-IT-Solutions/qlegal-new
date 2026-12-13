/** Inline icons from the approved JuanNotario prototype (stroke icons, currentColor). */

type IconProps = { className?: string; strokeWidth?: number }

function Svg({
	children,
	className,
	strokeWidth = 2,
	stroke = "currentColor",
}: IconProps & { children: React.ReactNode; stroke?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke={stroke}
			strokeWidth={strokeWidth}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			{children}
		</svg>
	)
}

export function CheckIcon({ strokeWidth = 3.4, stroke }: IconProps & { stroke?: string }) {
	return (
		<Svg strokeWidth={strokeWidth} stroke={stroke}>
			<path d="M4 12.5l5 5L20 6.5" />
		</Svg>
	)
}

export function DocumentCheckIcon() {
	return (
		<Svg strokeWidth={2.2}>
			<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
			<path d="M14 3v5h5" />
			<path d="M9 14l2 2 4-4" />
		</Svg>
	)
}

export function ChatIcon() {
	return (
		<Svg strokeWidth={2.2}>
			<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.7A8 8 0 1 1 21 12z" />
			<path d="M9 11h6M9 14h4" />
		</Svg>
	)
}

export function BackIcon() {
	return (
		<Svg strokeWidth={2.6}>
			<path d="M15 5l-7 7 7 7" />
		</Svg>
	)
}

export function SearchIcon() {
	return (
		<Svg strokeWidth={2.2}>
			<circle cx="11" cy="11" r="7" />
			<path d="M20 20l-3.5-3.5" />
		</Svg>
	)
}

export function UserIcon() {
	return (
		<Svg className="ic">
			<circle cx="12" cy="8" r="4" />
			<path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
		</Svg>
	)
}

export function MailIcon() {
	return (
		<Svg className="ic">
			<rect x="3" y="5" width="18" height="14" rx="3" />
			<path d="M3.5 7l8.5 6 8.5-6" />
		</Svg>
	)
}

export function PhoneIcon() {
	return (
		<Svg className="ic">
			<path d="M7 3h4l1.5 4.5-2.2 1.3a12 12 0 0 0 5.4 5.4l1.3-2.2L21 13v4a2 2 0 0 1-2 2A14 14 0 0 1 5 5a2 2 0 0 1 2-2z" />
		</Svg>
	)
}

export function LockIcon() {
	return (
		<Svg className="ic">
			<rect x="4" y="11" width="16" height="10" rx="3" />
			<path d="M8 11V8a4 4 0 0 1 8 0v3" />
		</Svg>
	)
}

export function EyeIcon() {
	return (
		<Svg className="on">
			<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
			<circle cx="12" cy="12" r="3" />
		</Svg>
	)
}

export function EyeOffIcon() {
	return (
		<Svg className="off">
			<path d="M17.9 17.9A10.6 10.6 0 0 1 12 19c-6.4 0-10-7-10-7a18 18 0 0 1 4.1-5M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M1 1l22 22" />
			<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
		</Svg>
	)
}

export function ArrowRightIcon() {
	return (
		<Svg strokeWidth={2.6}>
			<path d="M5 12h14M13 6l6 6-6 6" />
		</Svg>
	)
}

export function ShieldIcon() {
	return (
		<Svg strokeWidth={2.4}>
			<path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z" />
			<path d="M9 12l2 2 4-4" />
		</Svg>
	)
}
