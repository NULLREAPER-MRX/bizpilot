# BizPilot starter

A responsive salon/barbershop management MVP starter.

## Run locally
1. Install Node.js LTS.
2. Extract this folder.
3. Open a terminal in this folder.
4. Run `npm install`
5. Run `npm run dev`
6. Open the local URL printed by Vite.

## Current functionality
This starter includes a working front-end demo with browser-local demo data:
- Overview dashboard and sales chart
- Customers (add, search, delete)
- Services (add, delete)
- Appointments (book, search, mark complete)
- Sales (record)
- Expenses (add, delete)
- Reports and CSV export
- Business profile settings

Demo data is saved in the browser's localStorage. It is not cloud-synced, does not provide real multi-user authentication, and must not be used for real customer information or production operations yet.

## Supabase preparation
- Create a Supabase project.
- Copy `.env.example` to `.env`.
- Fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with your project URL and publishable/anon key.
- Run `supabase/schema.sql` in the Supabase SQL editor.

Important: this starter currently does not connect its CRUD screens to Supabase. The SQL is a starting schema and its policies need testing and review before production. Never put a service-role key in browser code.

## Build
`npm run build`

## M-Pesa customer payments

The Sales screen can start a Safaricom Daraja STK Push for customers.

1. Deploy this project to Netlify using `netlify.toml`.
2. In Netlify, add these environment variables:
   - `MPESA_CONSUMER_KEY`
   - `MPESA_CONSUMER_SECRET`
   - `MPESA_SHORTCODE`
   - `MPESA_PASSKEY`
   - `MPESA_CALLBACK_URL` (recommended: `https://YOUR-SITE.netlify.app/.netlify/functions/mpesa-callback`)
   - `MPESA_ENV=sandbox` for testing, or `MPESA_ENV=production` for live payments
3. Create Daraja credentials for the same shortcode, then redeploy.
4. Open a sale, choose M-Pesa, enter the customer's phone as `254...`, and send the prompt.

The current starter records STK Push requests as pending sales. The callback endpoint acknowledges Daraja notifications but does not yet persist callback status in a database. Add authenticated, tenant-scoped payment storage before accepting real customer information or production payments.

## Accounts and business workspaces

When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured, BizPilot shows account sign-up/sign-in and loads the Supabase businesses owned by the signed-in user.

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. Enable Email authentication in Supabase Authentication settings.
3. Copy `.env.example` to `.env` and add the Supabase URL and anon/publishable key.
4. Create an account, create a business, and use the workspace selector to switch between businesses.

Business rows are protected by the owner and row-level-security policies in the schema. Demo records remain browser-local unless the app is connected to tenant-scoped database CRUD for each module.

## Next development milestone
Implement Supabase Auth, business onboarding, then replace local demo storage with tenant-scoped database CRUD. Add automated tests for row-level security and cross-business access before launch.
