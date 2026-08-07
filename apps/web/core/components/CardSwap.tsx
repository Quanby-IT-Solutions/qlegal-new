"use client"

import React, {
	Children,
	cloneElement,
	forwardRef,
	isValidElement,
	useEffect,
	useLayoutEffect,
	useRef,
	type ReactElement,
	type ReactNode,
	type RefObject,
} from "react"
import gsap from "gsap"

export interface CardSwapProps {
	width?: number | string
	height?: number | string
	cardDistance?: number
	verticalDistance?: number
	delay?: number
	pauseOnHover?: boolean
	onCardClick?: (idx: number) => void
	skewAmount?: number
	easing?: "linear" | "elastic"
	/** When false, skip optical centering — better for bottom-right corner placement. */
	opticalCenter?: boolean
	children: ReactNode
}

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
	customClass?: string
}

export const Card = forwardRef<HTMLDivElement, CardProps>(({ customClass, ...rest }, ref) => (
	<div
		ref={ref}
		{...rest}
		className={`border-border bg-card absolute top-1/2 left-1/2 rounded-xl border [will-change:transform] [backface-visibility:hidden] [transform-style:preserve-3d] ${customClass ?? ""} ${rest.className ?? ""}`.trim()}
	/>
))
Card.displayName = "Card"

type CardRef = RefObject<HTMLDivElement | null>
interface Slot {
	x: number
	y: number
	z: number
	zIndex: number
}

const makeSlot = (i: number, distX: number, distY: number, total: number): Slot => ({
	x: i * distX,
	y: -i * distY,
	z: -i * distX * 1.5,
	zIndex: total - i,
})

const placeNow = (el: HTMLElement, slot: Slot, skew: number) =>
	gsap.set(el, {
		x: slot.x,
		y: slot.y,
		z: slot.z,
		xPercent: -50,
		yPercent: -50,
		skewY: skew,
		transformOrigin: "center center",
		zIndex: slot.zIndex,
		force3D: true,
	})

const CardSwap: React.FC<CardSwapProps> = ({
	width = 500,
	height = 400,
	cardDistance = 60,
	verticalDistance = 70,
	delay = 5000,
	pauseOnHover = false,
	onCardClick,
	skewAmount = 6,
	easing = "elastic",
	opticalCenter = true,
	children,
}) => {
	const config =
		easing === "elastic"
			? {
					ease: "elastic.out(0.6,0.9)",
					durDrop: 2,
					durMove: 2,
					durReturn: 2,
					promoteOverlap: 0.9,
					returnDelay: 0.05,
				}
			: {
					ease: "power1.inOut",
					durDrop: 0.8,
					durMove: 0.8,
					durReturn: 0.8,
					promoteOverlap: 0.45,
					returnDelay: 0.2,
				}

	const childArr = Children.toArray(children) as ReactElement<CardProps>[]

	// Keep the same RefObjects across re-renders. Recreating refs on every parent
	// render left the swap interval holding detached refs (current === null).
	const refs = useRef<CardRef[]>([])
	if (refs.current.length !== childArr.length) {
		refs.current = childArr.map((_, i) => refs.current[i] ?? React.createRef<HTMLDivElement>())
	}

	const order = useRef<number[]>([])
	const tlRef = useRef<gsap.core.Timeline | null>(null)
	const intervalRef = useRef<number>(0)
	const container = useRef<HTMLDivElement>(null)
	const configRef = useRef(config)
	configRef.current = config

	useLayoutEffect(() => {
		const total = refs.current.length
		order.current = Array.from({ length: total }, (_, i) => i)

		for (let i = 0; i < total; i++) {
			const el = refs.current[i]?.current
			if (!el) continue
			placeNow(el, makeSlot(i, cardDistance, verticalDistance, total), skewAmount)
		}
	}, [cardDistance, verticalDistance, skewAmount, childArr.length])

	useEffect(() => {
		const cardRefs = refs.current

		const swap = () => {
			if (order.current.length < 2) return

			const [front, ...rest] = order.current
			if (front === undefined) return

			const elFront = cardRefs[front]?.current
			if (!elFront) return

			const cfg = configRef.current
			const tl = gsap.timeline()
			tlRef.current = tl

			tl.to(elFront, {
				y: "+=500",
				duration: cfg.durDrop,
				ease: cfg.ease,
			})

			tl.addLabel("promote", `-=${cfg.durDrop * cfg.promoteOverlap}`)
			rest.forEach((idx, i) => {
				const el = cardRefs[idx]?.current
				if (!el) return
				const slot = makeSlot(i, cardDistance, verticalDistance, cardRefs.length)
				tl.set(el, { zIndex: slot.zIndex }, "promote")
				tl.to(
					el,
					{
						x: slot.x,
						y: slot.y,
						z: slot.z,
						duration: cfg.durMove,
						ease: cfg.ease,
					},
					`promote+=${i * 0.15}`
				)
			})

			const backSlot = makeSlot(
				cardRefs.length - 1,
				cardDistance,
				verticalDistance,
				cardRefs.length
			)
			tl.addLabel("return", `promote+=${cfg.durMove * cfg.returnDelay}`)
			tl.call(
				() => {
					gsap.set(elFront, { zIndex: backSlot.zIndex })
				},
				undefined,
				"return"
			)
			tl.to(
				elFront,
				{
					x: backSlot.x,
					y: backSlot.y,
					z: backSlot.z,
					duration: cfg.durReturn,
					ease: cfg.ease,
				},
				"return"
			)

			tl.call(() => {
				order.current = [...rest, front]
			})
		}

		intervalRef.current = window.setInterval(swap, delay)

		if (!pauseOnHover) {
			return () => clearInterval(intervalRef.current)
		}

		const node = container.current
		if (!node) {
			return () => clearInterval(intervalRef.current)
		}

		const pause = () => {
			tlRef.current?.pause()
			clearInterval(intervalRef.current)
		}
		const resume = () => {
			tlRef.current?.play()
			clearInterval(intervalRef.current)
			intervalRef.current = window.setInterval(swap, delay)
		}

		node.addEventListener("mouseenter", pause)
		node.addEventListener("mouseleave", resume)
		return () => {
			node.removeEventListener("mouseenter", pause)
			node.removeEventListener("mouseleave", resume)
			clearInterval(intervalRef.current)
			tlRef.current?.kill()
		}
	}, [cardDistance, verticalDistance, delay, pauseOnHover, childArr.length])

	const rendered = childArr.map((child, i) =>
		isValidElement<CardProps>(child)
			? cloneElement(child, {
					key: i,
					ref: refs.current[i],
					style: { width, height, ...(child.props.style ?? {}) },
					onClick: e => {
						child.props.onClick?.(e as React.MouseEvent<HTMLDivElement>)
						onCardClick?.(i)
					},
				} as CardProps & React.RefAttributes<HTMLDivElement>)
			: child
	)

	const stackSteps = Math.max(childArr.length - 1, 0)
	// Cards stack up-and-right from center; offset so the full stack sits optically centered.
	const centerOffsetX = opticalCenter ? -((stackSteps * cardDistance) / 2) : 0
	const centerOffsetY = opticalCenter ? (stackSteps * verticalDistance) / 2 : 0

	return (
		<div
			ref={container}
			className="relative overflow-visible [perspective:900px]"
			style={{
				width,
				height,
				transform:
					centerOffsetX !== 0 || centerOffsetY !== 0
						? `translate(${centerOffsetX}px, ${centerOffsetY}px)`
						: undefined,
			}}
		>
			{rendered}
		</div>
	)
}

export default CardSwap
