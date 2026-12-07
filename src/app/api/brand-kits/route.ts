import { auth, currentUser } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { isValidStylePreset } from "@/lib/plans"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Brand kits (BrandKit model), scoped to the signed-in user.
 *
 * GET  /api/brand-kits               — list the user's kits (newest first)
 * GET  /api/brand-kits?default=true — the user's default kit only
 *        (consumed by the Generate page / engine worker: apply the
 *        default kit's stylePreset + colors to a generation)
 * POST /api/brand-kits               — create { name, colors[], stylePreset?, logoUrl? }
 *        (the first kit a user creates becomes the default automatically)
 * PATCH /api/brand-kits              — { id, name?, colors?, stylePreset?, logoUrl?,
 *        isDefault? } — setting isDefault clears the previous default
 * DELETE /api/brand-kits?id=...      — delete a kit
 *
 * Every response is the user's own data only; ids are never trusted
 * across users (all lookups are scoped by userId).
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
      { error: "Brand kits need a connected database — none is configured." },
      { status: 503 }
    )
  }
  return null
}

function parseColors(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const colors = value
    .filter((c): c is string => typeof c === "string")
    .map((c) => c.trim())
    .filter((c) => /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(c))
  return colors.length > 0 ? colors : null
}

function serialize(kit: {
  id: string
  name: string
  colors: string[]
  logoUrl: string | null
  stylePreset: string | null
  isDefault: boolean
  createdAt: Date
  updatedAt: Date
}) {
  return { ...kit }
}

export async function GET(request: Request) {
  const noDb = requireDb()
  if (noDb) return noDb
  try {
    const user = await getDbUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const { searchParams } = new URL(request.url)
    if (searchParams.get("default") === "true") {
      const kit = await prisma.brandKit.findFirst({
        where: { userId: user.id, isDefault: true },
        orderBy: { updatedAt: "desc" },
      })
      return NextResponse.json({ brandKit: kit ? serialize(kit) : null })
    }
    const kits = await prisma.brandKit.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    })
    return NextResponse.json({ brandKits: kits.map(serialize) })
  } catch (error) {
    console.error("GET /api/brand-kits error:", error)
    return NextResponse.json({ error: "Couldn't load brand kits." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const noDb = requireDb()
  if (noDb) return noDb
  try {
    const user = await getDbUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const body = await request.json().catch(() => ({}))
    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (!name) {
      return NextResponse.json({ error: "A brand kit needs a name." }, { status: 400 })
    }
    const colors = parseColors(body.colors)
    if (!colors) {
      return NextResponse.json(
        { error: "Add at least one color as a hex value, e.g. #111827." },
        { status: 400 }
      )
    }
    const stylePreset =
      typeof body.stylePreset === "string" && isValidStylePreset(body.stylePreset)
        ? body.stylePreset
        : typeof body.stylePreset === "string" && body.stylePreset.trim() === ""
          ? null
          : null
    if (typeof body.stylePreset === "string" && body.stylePreset.trim() !== "" && !stylePreset) {
      return NextResponse.json({ error: "Unknown style preset." }, { status: 400 })
    }
    const logoUrl =
      typeof body.logoUrl === "string" && body.logoUrl.trim() !== ""
        ? body.logoUrl.trim()
        : null
    if (logoUrl && !/^https?:\/\//.test(logoUrl)) {
      return NextResponse.json({ error: "Logo URL must start with http:// or https://." }, { status: 400 })
    }
    const existingCount = await prisma.brandKit.count({ where: { userId: user.id } })
    const kit = await prisma.brandKit.create({
      data: {
        userId: user.id,
        name,
        colors,
        stylePreset,
        logoUrl,
        isDefault: existingCount === 0,
      },
    })
    return NextResponse.json({ brandKit: serialize(kit) }, { status: 201 })
  } catch (error) {
    console.error("POST /api/brand-kits error:", error)
    return NextResponse.json({ error: "Couldn't create the brand kit." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const noDb = requireDb()
  if (noDb) return noDb
  try {
    const user = await getDbUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const body = await request.json().catch(() => ({}))
    const id = typeof body.id === "string" ? body.id : ""
    if (!id) return NextResponse.json({ error: "Missing brand kit id." }, { status: 400 })
    const existing = await prisma.brandKit.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return NextResponse.json({ error: "Brand kit not found." }, { status: 404 })

    const data: {
      name?: string
      colors?: string[]
      stylePreset?: string | null
      logoUrl?: string | null
      isDefault?: boolean
    } = {}
    if (typeof body.name === "string" && body.name.trim() !== "") data.name = body.name.trim()
    if (body.colors !== undefined) {
      const colors = parseColors(body.colors)
      if (!colors) {
        return NextResponse.json({ error: "Add at least one valid hex color." }, { status: 400 })
      }
      data.colors = colors
    }
    if (body.stylePreset !== undefined) {
      if (body.stylePreset === null || body.stylePreset === "") data.stylePreset = null
      else if (isValidStylePreset(body.stylePreset)) data.stylePreset = body.stylePreset
      else return NextResponse.json({ error: "Unknown style preset." }, { status: 400 })
    }
    if (body.logoUrl !== undefined) {
      data.logoUrl =
        typeof body.logoUrl === "string" && body.logoUrl.trim() !== ""
          ? body.logoUrl.trim()
          : null
      if (data.logoUrl && !/^https?:\/\//.test(data.logoUrl)) {
        return NextResponse.json({ error: "Logo URL must start with http:// or https://." }, { status: 400 })
      }
    }
    if (body.isDefault === true) {
      // One default only: clear the current default first.
      await prisma.brandKit.updateMany({
        where: { userId: user.id, isDefault: true },
        data: { isDefault: false },
      })
      data.isDefault = true
    } else if (body.isDefault === false && existing.isDefault) {
      return NextResponse.json(
        { error: "Set another kit as default first — one kit must stay default." },
        { status: 400 }
      )
    }

    const kit = await prisma.brandKit.update({ where: { id }, data })
    return NextResponse.json({ brandKit: serialize(kit) })
  } catch (error) {
    console.error("PATCH /api/brand-kits error:", error)
    return NextResponse.json({ error: "Couldn't update the brand kit." }, { status: 500 })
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
    if (!id) return NextResponse.json({ error: "Missing brand kit id." }, { status: 400 })
    const existing = await prisma.brandKit.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return NextResponse.json({ error: "Brand kit not found." }, { status: 404 })
    await prisma.$transaction(async (tx) => {
      await tx.brandKit.delete({ where: { id } })
      if (existing.isDefault) {
        // Promote the newest remaining kit so a default always exists.
        const next = await tx.brandKit.findFirst({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
        })
        if (next) {
          await tx.brandKit.update({ where: { id: next.id }, data: { isDefault: true } })
        }
      }
    })
    return NextResponse.json({ deleted: true })
  } catch (error) {
    console.error("DELETE /api/brand-kits error:", error)
    return NextResponse.json({ error: "Couldn't delete the brand kit." }, { status: 500 })
  }
}
