import { CrystalLoader } from "@/components/crystal-loader"

export default function DashboardLoading() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center px-6 py-16">
      <CrystalLoader size={200} label="Loading…" />
    </div>
  )
}
