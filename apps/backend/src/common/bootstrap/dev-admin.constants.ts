/** Electronic Notary Administrator (ENA) dev bootstrap account. */
export const DEV_ADMIN_EMAIL = "admin@qlegal.local"
export const DEV_ADMIN_NAME = "Electronic Notary Administrator"

/** Super Admin dev bootstrap account. */
export const DEV_SUPER_ADMIN_EMAIL = "superadmin@qlegal.local"
export const DEV_SUPER_ADMIN_NAME = "Super Admin"

/**
 * Passwords are never committed here. Local bootstrap reads
 * `DEV_ADMIN_PASSWORD` / `DEV_SUPER_ADMIN_PASSWORD` from validated env
 * (`env.config.ts`). Production excludes `BootstrapModule` providers entirely.
 */
