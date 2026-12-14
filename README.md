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

## Next development milestone
Implement Supabase Auth, business onboarding, then replace local demo storage with tenant-scoped database CRUD. Add automated tests for row-level security and cross-business access before launch.
