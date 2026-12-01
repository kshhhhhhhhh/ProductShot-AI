import { SimplePage } from "@/components/landing/simple-page"

export default function CareersPage() {
  return (
    <SimplePage
      title="Careers"
      intro="There are no open roles right now."
    >
      <p>
        If you&apos;d like to work with us in future, write to{" "}
        <a href="mailto:support@productshot.ai" className="text-primary hover:underline">
          support@productshot.ai
        </a>{" "}
        and tell us what you do.
      </p>
    </SimplePage>
  )
}
