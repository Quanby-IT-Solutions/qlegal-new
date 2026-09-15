import { z } from "zod"

export const AdminLoginSchema = z.object({
	username: z.string().trim().min(1, "Username or email is required"),
	password: z.string().min(1, "Password is required"),
})

export type AdminLogin = z.infer<typeof AdminLoginSchema>
