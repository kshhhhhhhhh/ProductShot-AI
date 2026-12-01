import { inngest } from "./inngest-client"
import { prisma } from "./db"
import { replicate, waitForPrediction, getDimensions, GenerationInput } from "./replicate"
import { getStripeInstance } from "./stripe"

export const processGeneration = inngest.createFunction(
  { id: "process-generation", retries: 2, triggers: [{ event: "generation/process" }] },
  async ({ event, step }) => {
    const { generationId, input } = event.data as { generationId: string; input: GenerationInput }

    await step.run("update-status-processing", async () => {
      await prisma.generation.update({
        where: { id: generationId },
        data: { status: "PROCESSING" },
      })
    })

    const prediction = await step.run("create-prediction", async () => {
      const [width, height] = getDimensions(input.aspectRatio ?? "1:1")
      return await replicate.predictions.create({
        version: "stability-ai/sdxl:39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b",
        input: {
          prompt: input.prompt,
          negative_prompt: input.negativePrompt,
          image: input.imageUrl,
          width,
          height,
          num_outputs: input.numImages ?? 4,
          guidance_scale: input.guidanceScale ?? 7.5,
          num_inference_steps: input.numInferenceSteps ?? 30,
          seed: input.seed ?? -1,
          controlnet_conditioning_scale: input.controlNetConditioningScale ?? 0.8,
          scheduler: "K_EULER_ANCESTRAL",
        },
      })
    })

    await prisma.generation.update({
      where: { id: generationId },
      data: { replicatePredictionId: prediction.id },
    })

    const outputUrls = await step.run("wait-for-completion", async () => {
      return await waitForPrediction(prediction.id)
    })

    await step.run("update-completed", async () => {
      const generation = await prisma.generation.findUnique({
        where: { id: generationId },
      })

      await prisma.generation.update({
        where: { id: generationId },
        data: {
          status: "COMPLETED",
          outputImageUrls: outputUrls,
          completedAt: new Date(),
        },
      })

      if (generation?.userId) {
        await prisma.user.update({
          where: { id: generation.userId },
          data: { generationsUsed: { increment: input.numImages ?? 4 } },
        })
      }
    })

    return { generationId, outputUrls }
  }
)

export const handleStripeWebhook = inngest.createFunction(
  { id: "stripe-webhook", retries: 3, triggers: [{ event: "stripe/webhook" }] },
  async ({ event, step }) => {
    const { type, data } = event.data

    switch (type) {
      case "checkout.session.completed":
        await step.run("handle-checkout", async () => {
          const session = data.object
          const userId = session.metadata?.userId
          const plan = session.metadata?.plan

          if (userId && plan) {
            await prisma.user.update({
              where: { id: userId },
              data: {
                plan: plan as any,
                stripeCustomerId: session.customer as string,
                stripeSubscriptionId: session.subscription as string,
              },
            })
          }
        })
        break

      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await step.run("handle-subscription-change", async () => {
          const subscription = data.object
          const customerId = subscription.customer as string

          const user = await prisma.user.findUnique({
            where: { stripeCustomerId: customerId },
          })

          if (user) {
            const stripe = getStripeInstance()

            const priceId = subscription.items.data[0]?.price.id
            let newPlan = "FREE"

            const prices = await stripe.prices.list({ limit: 100 })
            for (const price of prices.data) {
              if (price.id === priceId) {
                const product = await stripe.products.retrieve(price.product as string)
                if (product.metadata?.plan) {
                  newPlan = product.metadata.plan
                }
                break
              }
            }

            await prisma.user.update({
              where: { id: user.id },
              data: {
                plan: newPlan as any,
                stripeSubscriptionId: subscription.id,
                stripeCurrentPeriodEnd: new Date(subscription.current_period_end * 1000),
              },
            })
          }
        })
        break

      case "invoice.payment_failed":
        await step.run("handle-payment-failed", async () => {
          const invoice = data.object
          const customerId = invoice.customer as string

          const user = await prisma.user.findUnique({
            where: { stripeCustomerId: customerId },
          })

          if (user) {
            await prisma.user.update({
              where: { id: user.id },
              data: { plan: "FREE" },
            })
          }
        })
        break
    }
  }
)

export const resetMonthlyUsage = inngest.createFunction(
  { id: "reset-monthly-usage", triggers: [{ cron: "0 0 1 * *" }] },
  async () => {
    await prisma.user.updateMany({
      data: { generationsUsed: 0, generationsReset: new Date() },
    })
  }
)