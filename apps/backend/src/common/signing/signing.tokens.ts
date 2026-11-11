/** Nest injection token for the configured {@link TrustAnchorStore}. */
export const TRUST_ANCHORS = Symbol("TRUST_ANCHORS")

/** Nest injection token for the organization seal. Null when no seal is configured. */
export const ORG_SEAL_SOURCE = Symbol("ORG_SEAL_SOURCE")
