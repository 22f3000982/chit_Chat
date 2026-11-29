# Chit Chat 💬

A private, WhatsApp-style chat for two people: **Sneha** and **Axon**.

Features: WhatsApp-style chat list (pin, archive, chat lock with secret code, hidden chats, unread badges, search) · name + password login · real-time messages · ✓ sent / ✓✓ delivered / blue ✓✓ read ·
online, typing… and last seen · hide last seen · turn off read receipts · photos & videos (up to 50 MB) ·
reply to a message (swipe right) · emoji reactions · edit messages for 15 min (shows "Edited") · paste or drag-and-drop photos · voice messages · speak-to-type (Hindi/English) · stickers · view once · disappearing messages · pin & star messages · search in chat · media gallery · dark mode · chat wallpaper · app lock PIN · phone notifications · message info · typing / recording indicator · contact info with message stats · scheduled messages · storage meter · offline sending · *bold* _italic_ ~strike~ `code` · send many photos at once (albums) · HD photos · delete for me / delete for everyone (also removes the file) · emoji · change password ·
installable on the phone home screen.

Built with React + Vite, Supabase (login, database, realtime, storage) and hosted on Vercel.

## One-time setup

### 1. Supabase
1. **SQL Editor → New query** → paste everything from [`supabase/setup.sql`](supabase/setup.sql) → **Run**.
2. **SQL Editor → New query** → paste [`supabase/create_users.sql`](supabase/create_users.sql), put the real
   passwords in place of `CHANGE_ME_SNEHA` / `CHANGE_ME_AXON` → **Run**. This creates both logins
   (to change a password later, just run it again with the new one).
3. **SQL Editor → New query** → paste [`supabase/update_1_chat_list.sql`](supabase/update_1_chat_list.sql) → **Run** (chat list: pin / archive / lock / hide).
4. **SQL Editor → New query** → paste [`supabase/update_2_react_edit.sql`](supabase/update_2_react_edit.sql) → **Run** (reactions + edit).
5. **SQL Editor → New query** → paste [`supabase/update_3_more_features.sql`](supabase/update_3_more_features.sql) → **Run** (voice, stickers, view once, pin, star, disappearing).
6. **Phone notifications**: run [`supabase/update_4_push.sql`](supabase/update_4_push.sql) and create an Edge Function
   named `notify` from [`supabase/functions/notify/index.ts`](supabase/functions/notify/index.ts) (JWT verification off),
   using the same secret in both and your VAPID keys (`npx web-push generate-vapid-keys`; put the public key in `src/config.js`).
7. **SQL Editor → New query** → paste [`supabase/update_5_info_schedule.sql`](supabase/update_5_info_schedule.sql) → **Run** (message stats + scheduled messages).
8. **SQL Editor → New query** → paste [`supabase/update_6_profile_photo.sql`](supabase/update_6_profile_photo.sql) → **Run** (profile photos).
9. **SQL Editor → New query** → paste [`supabase/update_7_keep_counts.sql`](supabase/update_7_keep_counts.sql) → **Run** (keeps message counts even after a bulk delete).
10. **SQL Editor → New query** → paste [`supabase/update_8_admin.sql`](supabase/update_8_admin.sql) → **Run** (adds a "Clear all chats" button in Settings for Axon only, with a DELETE confirmation; invisible to Sneha).
11. **SQL Editor → New query** → paste [`supabase/update_9_anti_delete.sql`](supabase/update_9_anti_delete.sql) → **Run** (adds the **sns.pop** switch: Axon-only to flip, in Settings → Admin. When it's on, "delete for everyone" stops wiping a message — it stays visible, tagged "Deleted by …", the same way for both accounts; nothing is hidden from Sneha).
12. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up" so nobody else can make an account.

### 2. Vercel
1. vercel.com → **Add New → Project** → import this GitHub repo.
2. Framework is detected as **Vite**. Click **Deploy**. That's it. Every push to `main` re-deploys automatically.

(The Supabase URL and public anon key live in `src/config.js`. You can also set them as
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` environment variables in Vercel instead.)

### 3. Install on the phone
Open the site → browser menu → **Add to Home screen** / **Install app**.

## Run locally
```bash
npm install
npm run dev
```
