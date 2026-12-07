# ProductShot AI — AI Product Photography SaaS

Describe a product in words and get studio-style product photos from AI. The free
engine generates from your text prompt — about one image every 45 seconds, at
around 768px, with a small watermark. Your uploaded photo is not used as an
input by the free engine yet.

> **Licence:** ProductShot AI is commercial software. The source code is sold
> under a commercial licence (see [LICENSE](LICENSE)) for the buyer's own use
> and may not be redistributed or resold. It is not open source and not free
> to clone.

## 🚀 Tech Stack

| Layer | Technology |
|-------|------------|
| **Framework** | Next.js 15 (App Router) + React 19 |
| **Language** | TypeScript 5.7 |
| **Styling** | Tailwind CSS 3.4 + shadcn/ui (Radix UI) |
| **Database** | PostgreSQL + Prisma 6 |
| **Auth** | Clerk |
| **Payments** | Stripe (Subscriptions + Usage-based) |
| **File Upload** | UploadThing |
| **AI Generation** | Pollinations.ai (free engine, live now — text-to-image); Replicate FLUX Schnell planned |
| **Background Jobs** | Inngest |
| **Email** | Resend (configured) |
| **Deployment** | Vercel (recommended) |
| **Observability** | Sentry (optional) |

## ✨ Features

- **AI Background Generation**: 8+ styles (Studio, Lifestyle, Outdoor, Seasonal, Dark, Gradient, Minimal) — generated from your text prompt
- **Batch Processing**: Generate up to 20 images per run (the free engine makes about one image every 45 seconds, so a batch takes a few minutes)
- **Brand Kits**: Planned — save colors, logos, style presets for consistent catalog imagery (needs a connected database)
- **Export**: Download generated images at the size the free engine returns (around 768px); a small Pollinations watermark is included on free images
- **Multi-platform Export**: Generated images are ready to upload to Amazon, Shopify, Instagram, TikTok, Etsy
- **API Access**: Planned for Business+ plans (not available yet)
- **White-label**: Remove branding (Business+)
- **Real-time Progress**: Per-image progress shown while a run is in progress

## 📋 Prerequisites

- Node.js 22+
- PostgreSQL database (local or cloud: Neon, Supabase, Vercel Postgres)
- Clerk account for authentication
- Stripe account for payments
- UploadThing account for file storage
- Replicate account for AI generation
- Inngest account for background jobs

## 🛠️ Quick Start

### 1. Install

```bash
npm install
```

### 2. Environment Setup

```bash
cp .env.example .env
```

Fill in all required environment variables:

```env
# Database
DATABASE_URL="postgresql://..."

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
STRIPE_PRICE_PRO_MONTHLY="price_..."
STRIPE_PRICE_PRO_ANNUAL="price_..."
STRIPE_PRICE_BUSINESS_MONTHLY="price_..."
STRIPE_PRICE_BUSINESS_ANNUAL="price_..."

# UploadThing
UPLOADTHING_SECRET="sk_live_..."
UPLOADTHING_APP_ID="..."

# Replicate
REPLICATE_API_TOKEN="r8_..."

# Inngest
INNGEST_EVENT_KEY="..."
INNGEST_SIGNING_KEY="..."

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_APP_NAME="ProductShot AI"
```

### 3. Database Setup

```bash
npm run db:push
npm run db:studio  # Optional: view database
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### 5. Start Inngest Dev Server (separate terminal)

```bash
npx inngest-cli dev
```

## 📁 Project Structure

```
src/
├── app/
│   ├── (dashboard)/          # Protected dashboard routes
│   │   ├── dashboard/        # Main dashboard
│   │   ├── generate/         # Generation interface
│   │   ├── generations/      # Generation history
│   │   ├── brand-kits/       # Brand kit management
│   │   ├── billing/          # Subscription management
│   │   └── settings/         # User settings
│   ├── api/
│   │   ├── generate/         # Generation API
│   │   └── webhooks/         # Stripe + Inngest webhooks
│   ├── sign-in/              # Clerk sign-in
│   ├── sign-up/              # Clerk sign-up
│   ├── globals.css           # Global styles
│   ├── layout.tsx            # Root layout
│   └── page.tsx              # Landing page
├── components/
│   ├── ui/                   # shadcn/ui components
│   ├── landing/              # Landing page sections
│   └── dashboard/            # Dashboard components
├── hooks/                    # Custom React hooks
├── lib/
│   ├── db.ts                 # Prisma client
│   ├── stripe.ts             # Stripe config & helpers
│   ├── replicate.ts          # AI generation logic
│   ├── inngest.ts            # Background job functions
│   ├── inngest-client.ts     # Inngest client
│   ├── uploadthing.ts        # UploadThing client
│   └── utils.ts              # Utility functions
├── prisma/
│   └── schema.prisma         # Database schema
├── uploadthing.ts            # UploadThing router
└── inngest.ts                # Inngest function exports
```

## 💳 Subscription Plans

| Plan | Monthly Generations | Price (Monthly) | Price (Annual) | Key Features |
|------|---------------------|-----------------|----------------|--------------|
| **Free** | 10 | $0 | — | Basic styles, single gen, watermarked |
| **Pro** | 500 | $29 | $290 | Batch (up to 20), Brand Kit, no watermark, priority |
| **Business** | 2,000 | $99 | $990 | API (planned), white-label, dedicated queue, custom models |
| **Enterprise** | Unlimited | Custom | Custom | SLA, on-premise, SSO, dedicated support |

## 🔌 API Reference

### Create Generation

```bash
POST /api/generate
Content-Type: multipart/form-data

image: File
settings: JSON string
```

Response:
```json
{ "generationId": "clx..." }
```

### Check Generation Status

```bash
GET /api/generate/:id
```

Response:
```json
{
  "id": "clx...",
  "status": "COMPLETED",
  "outputImageUrls": ["https://...", "https://..."],
  "prompt": "...",
  "settings": {...},
  "createdAt": "2025-01-15T10:30:00Z",
  "completedAt": "2025-01-15T10:30:45Z"
}
```

## 🧪 Testing

```bash
# Type checking
npm run lint

# Build verification
npm run build

# Database studio
npm run db:studio
```

## 🚀 Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import in Vercel
3. Add environment variables
4. Deploy

**Required Vercel Settings:**
- Build Command: `npm run build`
- Output Directory: `.next`
- Install Command: `npm install`

### Environment Variables for Production

Ensure all `.env` variables are set in Vercel dashboard, especially:
- `NEXT_PUBLIC_APP_URL` = your production URL
- Stripe webhook endpoint: `https://yourdomain.com/api/webhooks/stripe`
- Inngest endpoint: `https://yourdomain.com/api/webhooks/inngest`

### Database Migration

```bash
# For schema changes
npm run db:push
```

## 📝 Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with Turbopack |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Push Prisma schema to DB |
| `npm run db:studio` | Open Prisma Studio |
| `npm run postinstall` | Generate Prisma client |

## 🔐 Security

- All API routes protected by Clerk authentication
- Stripe webhooks verified with signing secret
- File uploads validated (type, size, count)
- No secrets in client bundle

## 📄 License

Proprietary commercial licence — see [LICENSE](LICENSE). The source code is
sold for the buyer's own use and may not be redistributed or resold. It is
not open source; do not fork, copy, or share it.

## 🙋 Support

- Documentation: [docs.productshot.ai](https://docs.productshot.ai)
- Discord: [discord.gg/productshotai](https://discord.gg/productshotai)
- Email: support@productshot.ai
- Issues: GitHub Issues

## 🗺️ Roadmap

- [ ] Video generation (product rotations)
- [ ] 3D asset generation (Gaussian splatting)
- [ ] Native Shopify app
- [ ] Mobile app (React Native)
- [ ] Advanced analytics dashboard
- [ ] Team collaboration features
- [ ] Custom model fine-tuning UI