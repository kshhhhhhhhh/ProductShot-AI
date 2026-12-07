import { randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import { auth, currentUser } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Per-user ProductShot API keys (ApiKey model) — NOT the owner provider
 * keys in the admin panel (Settings → API Keys). These keys let a user
 * call the ProductShot API as themselves.
 *
 * GET    /api/user-api-keys — list the user's keys (prefix, name,
 *          lastUsedAt, revoked state). The hash is never returned.
 * POST   /api/user-api-keys — create { name? }. Returns the full key
 *          ONCE in `key` — it is stored only as a bcrypt hash and can
 *          never be shown again. Copy it immediately.
 * DELETE /api/user-api-keys?id=... — revoke a key (soft-revoke via
 *          revokedAt; the row is kept for audit).
 */

async function getDbUser() {
  const { userId } = await auth()
  if (!userId) return null
  let user = await prisma.user.findUnique({ where: { clerkId: userId } })
  if (!user) {
    const clerkUser = await currentUser()
    const email =
      clerkUser?.primaryEmailAddress?.emailAddress ??
      clerkUser?.emailAddresses?.[0]?.emailAddress
    if (!email) return null
    user = await prisma.user.create({
      data: {
        clerkId: userId,
        email,
        name: clerkUser?.fullName ?? clerkUser?.firstName ?? null,
        imageUrl: clerkUser?.imageUrl ?? null,
      },
    })
  }
  return user
}

function requireDb() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "API keys need a connected database — none is configured." },
      { status: 503 }
    )
  }
  return null
}

export async function GET() {
  const noDb = requireDb()
  if (noDb) return noDb
  try {
    const user = await getDbUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const keys = await prisma.apiKey.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    })
    return NextResponse.json({ apiKeys: keys })
  } catch (error) {
    console.error("GET /api/user-api-keys error:", error)
    return NextResponse.json({ error: "Couldn't load API keys." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const noDb = requireDb()
  if (noDb) return noDb
  try {
    const user = await getDbUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const body = await request.json().catch(() => ({}))
    const name =
      typeof body.name === "string" && body.name.trim() !== ""
        ? body.name.trim()
        : "Default key"

    // Real random key: shown once, stored only as a bcrypt hash.
    const secret = randomBytes(24).toString("base64url")
    const key = `psk_live_${secret}`
    const keyHash = await bcrypt.hash(key, 10)
    const keyPrefix = `psk_live_${secret.slice(0, 6)}…`

    const created = await prisma.apiKey.create({
      data: { userId: user.id, keyHash, keyPrefix, name },
    })
    return NextResponse.json(
      {
        key,
        apiKey: {
          id: created.id,
          name: created.name,
          keyPrefix: created.keyPrefix,
          lastUsedAt: null,
          revokedAt: null,
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("POST /api/user-api-keys error:", error)
    return NextResponse.json({ error: "Couldn't create the API key." }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const noDb = requireDb()
  if (noDb) return noDb
  try {
    const user = await getDbUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id") ?? ""
    if (!id) return NextResponse.json({ error: "Missing API key id." }, { status: 400 })
    const existing = await prisma.apiKey.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return NextResponse.json({ error: "API key not found." }, { status: 404 })
    if (existing.revokedAt) {
      return NextResponse.json({ error: "This key is already revoked." }, { status: 400 })
    }
    await prisma.apiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
    })
    return NextResponse.json({ revoked: true })
  } catch (error) {
    console.error("DELETE /api/user-api-keys error:", error)
    return NextResponse.json({ error: "Couldn't revoke the API key." }, { status: 500 })
  }
}
