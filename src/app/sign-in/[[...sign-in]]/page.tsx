import { SignIn } from "@clerk/nextjs"

export default function SignInPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/dashboard"
        appearance={{
          elements: {
            formButtonPrimary: "bg-primary hover:bg-primary/90 text-primary-foreground w-full",
            card: "shadow-lg",
            formFieldInput: "w-full",
            formFieldLabel: "text-sm font-medium text-foreground",
            formFieldError: "text-sm text-destructive",
          },
          variables: {
            colorPrimary: "#3b82f6",
          },
        }}
      />
    </div>
  )
}
