# LandLink

Land lease, rental and sales marketplace for Davao City. Static HTML/CSS/JS front end on Supabase (Auth, Postgres with Row Level Security, Storage). Deploys to GitHub Pages or any static host.

## Project structure

```
LandLink_V2/
├─ index.html              Public homepage (listings, agents, detail drawer)
├─ about.html  contact.html  inquiry.html  reply.html
├─ login.html  signup.html  forgot-password.html  reset-password.html
├─ dashboard.html          Member dashboard (own listings, documents, inquiries)
├─ agent.html              Agent portal (assigned properties, inquiries, own profile)
├─ messages.html           Clients: my inquiries and replies
├─ reply.html              Two-way conversation page (popup or full page)
├─ admin.html              Admin: users, listings, agents, inquiries
├─ profile.html            Legacy standalone profile page (not linked; the dashboard has a Profile view)
├─ assets/
│  ├─ css/
│  │  ├─ base.css          Shared legacy components (forms, tables, modals)
│  │  ├─ site.css          Public-site design system (tokens, header, hero, cards, motion)
│  │  ├─ responsive.css    Responsive rules for dashboard/admin/profile
│  │  ├─ dashboard.css     App-shell components (sidebar, cards, stats, lists)
│  │  ├─ admin.css         Admin tables and modals (base)
│  │  ├─ app.css           ONE theme for dashboard, admin and agent portal
│  │  └─ chat.css          Conversation page + messages list
│  └─ js/
│     ├─ core/
│     │  ├─ config.js      Supabase URL + anon key (edit this)
│     │  ├─ backend.js     Supabase client + shared helpers
│     │  ├─ layout.js      Shared header/footer, auth-aware nav (public pages)
│     │  ├─ shell.js       App shell: drawer, user chip, toasts, view routing (admin, agent)
│     │  └─ ui.js          Scroll reveal, count-up, toast
│     └─ pages/            One script per page (home, admin, dashboard, login, inquiry, chat…)
├─ supabase/
│  ├─ migrations/          Run in numeric order
│  └─ promote_admin.sql    Promote a registered user to admin
└─ docs/README.md          Original setup notes
```

## Setup

1. Create a Supabase project and copy the Project URL and **anon** key into `assets/js/core/config.js`. Never put a `service_role` key in browser code.
2. In the Supabase SQL Editor run the files in `supabase/migrations/` in order:
   1. `001_schema.sql` – profiles, listings, inquiries, policies, image bucket
   2. `002_profile_pictures.sql` – avatar bucket
   3. `003_property_documents.sql` – legal documents + private bucket
   4. `004_agents.sql` – **agents** and `listings.agent_id`; also restricts public reads to *approved* listings
   5. `005_agent_portal.sql` – `agent` role, links agents to login accounts, and RLS so agents see only their own properties and inquiries
   6. `006_chat.sql` – two-way chat: clients can read/answer their conversation, only participants can post, sender role set by the database, status follows the conversation, Realtime on
   7. `007_agent_applications.sql` – agent sign-up: "Agent" account type, applications table, and admin approve/reject functions
3. Register through `signup.html`, then run `supabase/promote_admin.sql` (edit the email first) to make that account the administrator.
4. Set your site URL and redirect URLs in Supabase → Authentication → URL Configuration.

## Agents

Every listing can be assigned a LandLink agent.

- Admin → **Agents** tab: add, edit, hide or delete agents (photo, phone, email, licence, areas, languages, bio).
- Admin → **Listings** → Add/Edit: pick the **Assigned agent**.
- Public site: each property card shows its agent; the detail drawer has the full agent profile with call and email buttons; the homepage has an **Our agents** section.
- Listings without an agent fall back to the LandLink Property Desk contact.
- Only administrators can assign agents (enforced by a database trigger), so members cannot assign themselves.

### Becoming an agent

Anyone can apply at `signup.html?type=agent` (linked from the homepage Agents section and the footer). They enter their licence number, areas, languages, experience and a short bio. The application appears in Admin → Agents → **Agent applications** (with a count on the sidebar). **Approve** creates their agent profile, links their login and gives them the agent portal in one step; **Reject** keeps them as a regular member. Admins can still add agents manually and link an existing account by email.

### Agent portal (`agent.html`)

1. The agent registers normally at `signup.html`.
2. In Admin → Agents → Add/Edit, enter that person's email under **Login account email**. This links the account, sets its role to `agent` and approves it. Clearing the field (or deleting the agent) removes portal access.
3. On login, agents are sent to `agent.html` (admins to `admin.html`, members to `dashboard.html`).

An agent sees an overview (assigned, live, pending, inquiries), their assigned properties, the inquiries on them (reply in chat, mark replied/closed), and can edit their own public profile (phone, email, bio, areas, languages, photo). Name, licence and visibility stay admin-controlled.

## What the public site shows

Price (with per-sqm for sales and period for leases/rent), lot area in sqm and hectares, land type, listing type, reference code, date listed, lease/rental/sale terms, approved public legal documents, an embedded map plus a Google Maps link, the assigned agent, and live counts (listings, hectares, agents, neighbourhoods). Property pages are shareable: `index.html#property=<listing id>`.

Until the database has approved listings, three clearly labelled **sample** listings and agents are shown. They are display-only and never written to the database.

## Local preview

```powershell
python -m http.server 8000
```

Then open http://localhost:8000/index.html (serve over HTTP; opening files directly breaks Supabase and relative assets).

## Security notes

- Row Level Security is the real access control. Test with anonymous, pending, approved and admin accounts before launch.
- Do not keep real credentials in this repository or its docs. Use a strong, unique admin password and change any password that was ever written into a README.
- Add CAPTCHA or rate limiting before a high-traffic public launch (public inquiries are insert-only).

## Chat

- **Clients** send an inquiry, then follow it at `messages.html` (also linked in the header when signed in) and reply in the same conversation.
- **Staff** (administrator, listing owner, assigned agent) answer from their dashboard. Conversations open in a popup or a full page.
- Live updates via Supabase Realtime with a polling fallback, de-duplicated messages, send with retry, day separators, an unread "new messages" pill, quick replies for staff, close/reopen, and an offline banner.
- Status follows the conversation automatically: a staff reply marks it *replied*; a client follow-up marks it *new* again.
- Security: only the client, the owner, the assigned agent or an admin can post; the `sender` role is set by a database trigger so it can't be spoofed. This also closes a gap where any signed-in user could post into any conversation.

## Brand assets (`assets/img/`)

The official logo is vector. It was rebuilt from the supplied PNG: the mark is traced and the ring is exact geometry (true circular arcs), and the wordmark is typeset as Montserrat outlines (ExtraBold "LAND", Medium "LINK"). The original raster is kept in `assets/img/source/logo-original.png`.

| File | Use |
| --- | --- |
| `logo-stacked.svg` / `.png` | Primary logo (mark above wordmark): print, documents, large placements. PNG is 1200 px, transparent. |
| `logo-horizontal.svg` / `.png` | Header, email, slides. Used in the site header. |
| `logo-mark.svg` | Mark only: avatars, login cards, small spaces. |
| `*-light.svg` | Same logos recoloured for dark green backgrounds (sidebars, footer, hero). |
| `favicon.svg`, `favicon-32.png`, `/favicon.ico` | Browser tab icons. |
| `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Home-screen / PWA icons, referenced by `site.webmanifest`. |
| `og-image.svg` / `.png` | 1200×630 social sharing card. |

Logo colours: green `#113A28`, tan `#B29A77`. Light variant: beige `#EBE0D0` and tan `#C9B48A`. Keep clear space around the logo of at least the height of the arrow tip, and do not stretch or recolour it.

After you deploy, change `og:image` in `index.html` to the absolute URL of `og-image.png` (social networks require a full URL).
## Design tokens

- **Palette:** forest green `#033021` (hero, sidebars, primary buttons) and beige `#EBE0D0` (highlights, badges, chips), with tints and shades of those two hues: `#022418` (deep green hover/footer), `#1D6B4F` (mid green), `#F6F0E5` (page), `#E2D7C4` (hairlines). Red/amber stay as error/pending status colors.
- **Fonts:** Plus Jakarta Sans (headings), Inter (body text), Manrope (buttons, nav, labels, tabs).
- Tokens live at the top of `assets/css/site.css` (public site), `assets/css/app.css` (dashboards) and `assets/css/chat.css` (chat). Change them there.


