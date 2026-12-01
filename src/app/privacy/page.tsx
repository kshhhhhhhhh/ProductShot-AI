import { SimplePage } from "@/components/landing/simple-page"

export default function PrivacyPage() {
  return (
    <SimplePage
      title="Privacy Policy"
      intro="A short summary of how ProductShot AI handles your data."
    >
      <p>
        We collect the account details you provide when you sign up, the product images you
        upload, and the generations you create, so the service can work. Uploaded images are
        used to generate your photos and are not sold or shared with advertisers.
      </p>
      <p>
        Payments are processed by Stripe; we do not store your card details. You can ask for
        your account and uploaded images to be deleted by writing to{" "}
        <a href="mailto:support@productshot.ai" className="text-primary hover:underline">
          support@productshot.ai
        </a>
        .
      </p>
      <p>This page is a summary, not legal advice. A full privacy policy will replace it before launch.</p>
    </SimplePage>
  )
}
