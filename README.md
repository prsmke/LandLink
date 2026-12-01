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
