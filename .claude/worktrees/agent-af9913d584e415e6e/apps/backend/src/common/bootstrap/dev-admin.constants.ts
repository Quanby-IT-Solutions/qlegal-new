/** Electronic Notary Administrator (ENA) dev bootstrap account. */
export const DEV_ADMIN_EMAIL = "admin@qlegal.local"
export const DEV_ADMIN_NAME = "Electronic Notarial Admin"

/** Super Admin (NotarioPH) dev bootstrap account. */
export const DEV_SUPER_ADMIN_EMAIL = "superadmin@qlegal.local"
export const DEV_SUPER_ADMIN_NAME = "Quanby Legal Tech Team"

/** Token Warehouse operator bootstrap account. */
export const DEV_WAREHOUSE_EMAIL = "warehouse@qlegal.local"
export const DEV_WAREHOUSE_NAME = "Token Warehouse"

/** Accounting operator bootstrap account. */
export const DEV_ACCOUNTING_EMAIL = "accounting@qlegal.local"
export const DEV_ACCOUNTING_NAME = "QLegal Accounting"

/** Sales operator bootstrap account. */
export const DEV_SALES_EMAIL = "sales@qlegal.local"
export const DEV_SALES_NAME = "QLegal Sales"

/**
 * Passwords are never committed here. Bootstrap reads
 * `DEV_ADMIN_PASSWORD` / `DEV_SUPER_ADMIN_PASSWORD` / `DEV_WAREHOUSE_PASSWORD`
 * / `DEV_ACCOUNTING_PASSWORD` / `DEV_SALES_PASSWORD`
 * from validated env. Staging may set these; true production must not.
 */
