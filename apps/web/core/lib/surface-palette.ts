/**
 * The three tones the dashboard, transactions and QChat surfaces mark things with.
 *
 * **These are brand roles, not literal colours.** The names are historical — they used to be
 * three hard-coded hexes (`#384B70`, `#507687`, `#B8001F`) that belonged to neither brand, and
 * the first two were desaturated blue-greys close enough that a pill tinted with one was
 * indistinguishable from a pill tinted with the other. Each tone now reads the `--brand-*` var
 * the active theme publishes, so a build wears the colours of the door it serves:
 *
 * | tone      | var                 | NotarioPH | Quanby Legal |
 * | --------- | ------------------- | --------- | ------------ |
 * | `navy`    | `--brand-navy`      | `#0B2A68` | `#4A0173`    |
 * | `teal`    | `--brand-royal`     | `#2F6BFF` | `#8B30EC`    |
 * | `crimson` | `--brand-red`       | `#D71920` | `#D91F8C`    |
 *
 * **Why `var()` inline rather than a `--tone-*` custom property.** A custom property that
 * references another is substituted where it is *defined*, so a `--tone-navy` declared on
 * `:root` would bake in the root brand and ignore the `.client-notarioph` / `.enp-notarioph`
 * shell that actually sets `--brand-*`. Written inline, the substitution happens at the element
 * and follows the shell. The fallback hexes are NotarioPH's, for the rare surface rendered
 * outside a shell — Quanby Legal declares `--brand-*` on `html[data-brand="qlegal"]` itself, so
 * it never reaches them.
 *
 * **Dark mode needs its own ink.** `--brand-navy` is `#0B2A68` against a `#0A1C3D` card; tinting
 * dark-on-dark is invisible. The `dark:` half lifts the ink toward `--brand-royal-soft` instead,
 * keeping the two tones apart by both lightness and saturation.
 */
export type SurfaceTone = "navy" | "teal" | "crimson"

/** Soft tint + matching ink, for pills and icon tiles. */
export const surfaceMark: Record<SurfaceTone, string> = {
	navy: "bg-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_10%,transparent)] text-[var(--brand-navy,#0b2a68)] dark:bg-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_18%,transparent)] dark:text-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_30%,white)]",
	teal: "bg-[color-mix(in_srgb,var(--brand-royal,#2f6bff)_12%,transparent)] text-[color-mix(in_srgb,var(--brand-royal,#2f6bff)_82%,black)] dark:bg-[color-mix(in_srgb,var(--brand-royal,#2f6bff)_26%,transparent)] dark:text-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_80%,white)]",
	crimson:
		"bg-[color-mix(in_srgb,var(--brand-red,#d71920)_10%,transparent)] text-[color-mix(in_srgb,var(--brand-red,#d71920)_90%,black)] dark:bg-[color-mix(in_srgb,var(--brand-red,#d71920)_28%,transparent)] dark:text-[color-mix(in_srgb,var(--brand-red,#d71920)_40%,white)]",
}

/** Ink only, for headings and body copy that should carry a tone. */
export const surfaceText: Record<SurfaceTone, string> = {
	navy: "text-[var(--brand-navy,#0b2a68)] dark:text-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_30%,white)]",
	teal: "text-[color-mix(in_srgb,var(--brand-royal,#2f6bff)_82%,black)] dark:text-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_80%,white)]",
	crimson:
		"text-[color-mix(in_srgb,var(--brand-red,#d71920)_90%,black)] dark:text-[color-mix(in_srgb,var(--brand-red,#d71920)_40%,white)]",
}

/** Top rule, for cards that announce their tone along one edge. */
export const surfaceEdge: Record<SurfaceTone, string> = {
	navy: "border-t-[var(--brand-navy,#0b2a68)] dark:border-t-[var(--brand-royal-soft,#6b93ff)]",
	teal: "border-t-[var(--brand-royal,#2f6bff)] dark:border-t-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_60%,white)]",
	crimson:
		"border-t-[var(--brand-red,#d71920)] dark:border-t-[color-mix(in_srgb,var(--brand-red,#d71920)_60%,white)]",
}

/** The same rule down the leading edge, for cards railed on the left rather than the top. */
export const surfaceRail: Record<SurfaceTone, string> = {
	navy: "border-l-[var(--brand-navy,#0b2a68)] dark:border-l-[var(--brand-royal-soft,#6b93ff)]",
	teal: "border-l-[var(--brand-royal,#2f6bff)] dark:border-l-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_60%,white)]",
	crimson:
		"border-l-[var(--brand-red,#d71920)] dark:border-l-[color-mix(in_srgb,var(--brand-red,#d71920)_60%,white)]",
}

/** The same stripe drawn as a `::before` bar, for rows that cannot carry a real border. */
export const surfaceBar: Record<SurfaceTone, string> = {
	navy: "before:bg-[var(--brand-navy,#0b2a68)] dark:before:bg-[var(--brand-royal-soft,#6b93ff)]",
	teal: "before:bg-[var(--brand-royal,#2f6bff)] dark:before:bg-[color-mix(in_srgb,var(--brand-royal-soft,#6b93ff)_60%,white)]",
	crimson:
		"before:bg-[var(--brand-red,#d71920)] dark:before:bg-[color-mix(in_srgb,var(--brand-red,#d71920)_60%,white)]",
}

/**
 * Full-strength fill, for the one element on a surface that has to lead.
 *
 * Dark lifts navy to royal: `--brand-navy` filled solid against a midnight card is a block of
 * near-background, which is not what "this one leads" should look like.
 */
export const surfaceSolid: Record<SurfaceTone, string> = {
	navy: "bg-[var(--brand-navy,#0b2a68)] text-white dark:bg-[var(--brand-royal,#2f6bff)]",
	teal: "bg-[var(--brand-royal,#2f6bff)] text-white",
	crimson: "bg-[var(--brand-red,#d71920)] text-white",
}
