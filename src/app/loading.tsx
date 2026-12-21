import { CrystalLoader } from "@/components/crystal-loader"

export default function Loading() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-6">
      <CrystalLoader size={220} label="Loading ProductShot AI…" />
    </main>
  )
}
