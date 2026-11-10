import type { CSSProperties } from "react"

/**
 * Clockwise rotation of a field's content, in 90° steps (AD4).
 *
 * The field's box stays the axis-aligned rectangle the initiator placed —
 * dragging, resizing and overlap checks are unchanged. Rotation turns what is
 * drawn INSIDE the box: the label in the editor, the signature preview in the
 * signing view, and the signature image in the merged PDF (the backend's
 * `rotatedPlacement` is the same rule, so all three agree).
 */
export type FieldRotation = 0 | 90 | 180 | 270

export const FIELD_ROTATIONS: readonly FieldRotation[] = [0, 90, 180, 270]

/** The next step clockwise: 0 → 90 → 180 → 270 → 0. */
export function nextRotation(rotation: FieldRotation | undefined): FieldRotation {
	return (((rotation ?? 0) + 90) % 360) as FieldRotation
}

/** Narrow an untrusted value (an older payload, a test fixture) to a rotation. */
export function asRotation(value: unknown): FieldRotation {
	return value === 90 || value === 180 || value === 270 ? value : 0
}

/**
 * CSS that draws a field's content turned by `rotation` inside its box.
 *
 * Apply to an absolutely positioned child of the field box. For 90/270 the
 * content is laid out at the box's height × width and then turned, so text
 * and images fill the box sideways instead of being squashed into it. For an
 * upright field this is the identity: no transform at all, so nothing about
 * pre-AD4 rendering changes.
 */
export function rotatedContentStyle(
	rotation: FieldRotation | undefined,
	box: { width: number; height: number }
): CSSProperties {
	const r = rotation ?? 0
	if (r === 0) return { position: "absolute", inset: 0 }
	const sideways = r === 90 || r === 270
	return {
		position: "absolute",
		left: "50%",
		top: "50%",
		width: sideways ? box.height : box.width,
		height: sideways ? box.width : box.height,
		transform: `translate(-50%, -50%) rotate(${r}deg)`,
		transformOrigin: "center",
	}
}
