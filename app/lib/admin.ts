import { clerkClient } from "@clerk/nextjs/server"
import { AppError } from "./errors"

export async function requireAdmin(userId: string) {
  const configuredEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)

  if (configuredEmails.length === 0) {
    throw new AppError("Admin access is not configured", 403)
  }

  const user = await (await clerkClient()).users.getUser(userId)
  const emails = user.emailAddresses.map((email) => email.emailAddress.toLowerCase())

  if (!emails.some((email) => configuredEmails.includes(email))) {
    throw new AppError("Forbidden", 403)
  }
}
