# Put your cooking app online with logins

Do this on a computer. You need a Supabase account (free plan) and your Netlify account.

## 1. Create the database
1. In Supabase, create a new project. Keep the database password it gives you somewhere safe.
2. Open **SQL Editor**, start a new query, paste everything from `setup.sql`, and press **Run**.

## 2. Let friends sign up without a confirmation email
Open **Authentication**, then the **Email** provider settings, and turn off email confirmation. Supabase's built-in email only reaches members of your own Supabase team, so friends would never get the email.

## 3. Connect the site
1. In Supabase, find your **Project URL** and **Publishable key** (Settings, API Keys).
2. Open `site/config.js` in a text editor, paste both between the quotes, and save. These two are safe to be public. Never put the secret key there.

## 4. Put it online
1. Go to https://app.netlify.com/drop and drag in the `site` folder.
2. Open the address Netlify gives you and **create your own account first**. The first account is the owner and can delete any shared recipe.
3. Send friends the link.

On a phone, "Add to Home Screen" makes it open like an app.

## Later
**Change the AI limits.** Run this in SQL Editor. A price estimate counts as 3 requests.

    update settings set ai_per_person = 10, ai_everyone = 100;

**Monthly limits.** Run `upgrade-ai-limits.sql` once. Each person then gets 15 photo scans and 8 price checks a month. Importing a recipe from a picture counts as a photo scan. A request that fails is given back. To change the limits:

    update settings set photos_per_month = 15, prices_per_month = 8;

If the AI function was already deployed, paste the new `ai-function.ts` into it as well.

**A friend forgot their password.** Run this, tell them the temporary password, and use their email:

    update auth.users set encrypted_password = extensions.crypt('temporary-123', extensions.gen_salt('bf'))
    where email = 'friend@example.com';

For self-service resets, connect an email sender in Supabase, add your site address to the allowed redirect URLs, and set `passwordEmails: true` in `config.js`.

**Stop new sign-ups.** Turn off new user sign-ups in the Authentication settings. Existing accounts keep working.

**Update the site.** Drag the new `site` folder onto your Netlify project's Deploys page. Accounts and data stay in Supabase.

## Turn on AI when you are ready
AI starts switched off, and its buttons are hidden.
1. In the Claude Console (platform.claude.com), add credit, set a monthly spend limit, and create an API key.
2. In Supabase, open **Edge Functions**, choose **Deploy a new function**, then **Via Editor**. Name it `ai`, replace the code in `index.ts` with everything from `ai-function.ts`, and deploy.
3. In Edge Functions **Secrets**, add `ANTHROPIC_API_KEY` with your key as the value.
4. In `site/config.js`, change `ai: false` to `ai: true`, then drag the `site` folder onto your Netlify project's Deploys page.
5. Try a photo scan and a price estimate yourself first.

## Community: photos, likes and comments
Run `upgrade-community.sql` once, after `upgrade-friends.sql` and `upgrade-admin.sql`. Members can then post photos of their cooking, and like and comment on posts and shared recipes. Reported posts show up in the Admin tab. You can delete any post or comment. Anyone can block a person: the two stop seeing each other's posts, recipes and comments. As the admin you still see people who blocked you. Each person can post 10 photos and 60 comments a day. Photos are made small before they are saved, about 100 to 300 KB each, and are kept in the database, so the free 500 MB holds roughly 1,500 to 4,000 of them.

## Contact tab
Run `upgrade-feedback.sql` once, after `upgrade-friends.sql` and `upgrade-admin.sql`. People write from the Contact tab on their account page or the Send feedback link at the end of each page. Messages show up in the Admin tab, where you can reply. There is no email alert: a number on your account button shows unanswered messages.

## Admin tab
Run `upgrade-admin.sql` once, after `upgrade-friends.sql`. The last line shows which account is the admin. To make a different account the admin, use its email here:

    update settings set owner = (select id from auth.users where email = 'you@example.com');
