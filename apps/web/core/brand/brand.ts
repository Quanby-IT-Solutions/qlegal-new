import { brandById, type Brand } from "@repo/contracts"

import { env } from "@/env"

/**
 * The brand this build serves (`SET-3`).
 *
 * NotarioPH is a white label of the same product. Until now the difference between the two
 * was a *branch*: `notario.ph-redep` carried 394 hand-edited mentions across 83 files that
 * `dev` did not, so every merge fought them and a fix shipped to one door reached the other
 * only if someone remembered. One codebase, one env var, two deployments.
 *
 * **A module constant, deliberately.** Each brand is already its own deployment with its
 * own env, so nothing has to resolve this per request — which is what lets a copy string
 * stay a plain template literal instead of needing a context, a provider and a hook just to
 * say its own name. It works identically in server components, client components, route
 * metadata and `generateMetadata`.
 *
 * If one deployment ever has to serve both domains, this file becomes a request-scoped
 * resolver and the call sites do not change. That is the whole reason it is a module and
 * not a constant sprinkled around.
 */
export const brand: Brand = brandById(env.NEXT_PUBLIC_BRAND)

/** Whether this build is the white label, for the few places that differ structurally. */
export const isNotarioPh = brand.id === "notarioph"

export type { Brand } from "@repo/contracts"
