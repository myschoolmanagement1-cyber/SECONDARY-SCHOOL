# School Management System

React 18 + Vite + Supabase school management application. Each school is deployed as an independent installation with its own Supabase project and Vercel project.

## Requirements

- Node.js 18 or newer
- npm
- One Supabase project for this school
- GitHub and Vercel accounts for deployment

## Local setup

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to this school's Supabase Project URL and publishable/anon key.
4. Apply all eight SQL migrations in `supabase/migrations/` in ascending numeric order (`00001` through `00008`).
5. Start the app with `npm run dev`.

## First account and authority model

- The first account created in an empty Supabase installation is automatically assigned the `super_admin` role by a database trigger.
- A transaction-scoped advisory lock serializes simultaneous first registrations so only one account can become Super Admin.
- Later public registrations cannot self-assign `super_admin` or `principal`.
- The Super Admin appoints an existing active staff account as Principal from the Super Admin dashboard.
- The Principal continues to manage day-to-day school operations and staff assignments. The Super Admin controls employment status and Principal succession.
- Employment status changes and Principal appointments are performed through protected database functions and recorded in `audit_logs`.
- Staff whose employment status is not `active` are denied application access. The browser rechecks status every 30 seconds while a session is active; database RLS policies also use the profile's active flag where configured.

## Important migration note

`00007_super_admin_governance.sql` extends the existing schema. `00008_school_website_builder.sql` adds the public website builder. Apply migrations `00001` through `00008` exactly once, in numeric order. For an existing production database, take a backup first and test all pending migrations on a copy before applying them. Existing legacy Principal accounts are not automatically converted into Super Admin accounts.

## Environment variables

For local development, copy `.env.example` to `.env.local`. For Vercel, configure these variables under Project Settings → Environment Variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

The `VITE_` prefix means these values are delivered to the browser. Use only the Supabase publishable/anon key. Never place a `service_role` key, database password, or other server secret in a Vite variable or frontend file.

## Deploy to Vercel

1. Push this project to GitHub.
2. Import the repository into Vercel as a Vite application.
3. Add the two environment variables above for the relevant deployment environments.
4. Deploy with `npm run build`; the output directory is `dist`.
5. Apply the Supabase migrations to the Supabase project connected to that Vercel deployment.

For another school, create a separate Supabase project and separate Vercel project, then use that school's credentials. Do not share databases between independent school installations.

## Build verification

Run `npm install` followed by `npm run build` before deployment. A production build and live Supabase integration test are still required after the migration is applied to the target school's Supabase project.

## Super Admin governance phase

This package adds the first implementation of the proprietor-level Super Admin portal, staff employment controls, and Principal succession. The Principal's staff screen remains for staff account creation, directory review, and academic assignments; it no longer offers employment suspension/reactivation or Principal appointment controls.


## Phase 3 — Public Website Builder

Apply `supabase/migrations/00008_school_website_builder.sql` after migrations 00001–00007. The Super Admin can edit the home page sections, reorder or hide sections, add text/feature/hero sections, change the global colours and font, save drafts, and publish the website. The public home page reads only published content. Draft content is not exposed through the public-facing database views.

This is the first usable content-builder release, not yet a full freeform page designer. Drag-and-drop positioning, multi-page navigation, media library, revision history/restore, HTML/CSS/JS editing, and advanced responsive layout controls are planned for later increments. Do not insert untrusted custom scripts into the public website.


## Combined release contents

This ZIP combines the original school management application, the Super Admin governance phase, and the Phase 3 public website builder. It is the complete current source package; you do not need to merge earlier phase ZIPs.

### Supabase setup warning

Use the individual files in `supabase/migrations/` in numeric order (`00001` to `00008`). The older `supabase/complete_supabase_setup.sql` is a legacy baseline script and does not include the later Phase 2 and Phase 3 migrations. Do not run it in addition to the numbered migrations.

### Before going live

This source package has not yet been verified by a successful production build or a live Supabase migration/integration test. Run `npm install` and `npm run build`, then apply the migrations to a fresh test Supabase project and verify account creation, role permissions, staff status changes, Principal appointment, and website publishing before using real school data.
