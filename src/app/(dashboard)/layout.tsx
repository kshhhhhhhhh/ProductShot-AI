import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { DashboardClientLayout } from "./DashboardClientLayout"
import { isOwner } from "@/lib/admin"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { userId } = await auth()

  if (!userId) {
    redirect("/sign-in")
  }

  // The owner sees the API Keys link in the sidebar; nobody else does.
  const owner = await isOwner()

  return <DashboardClientLayout isOwner={owner}>{children}</DashboardClientLayout>
}