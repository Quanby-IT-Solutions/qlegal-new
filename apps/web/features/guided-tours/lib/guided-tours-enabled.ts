/** Guided (NextStep) tours are off unless `NEXT_PUBLIC_GUIDED_TOURS_ENABLED=true`. */
// eslint-disable-next-line no-restricted-properties
export const GUIDED_TOURS_ENABLED = process.env.NEXT_PUBLIC_GUIDED_TOURS_ENABLED === "true"
