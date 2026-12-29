# What's in my fridge

A mobile cooking app: enter what you have, get matching recipes, plan dinner, and share recipes with friends.

- `site/` is the whole website, plain HTML and JavaScript with no build step. Netlify serves this folder.
- `site/config.js` holds the Supabase address and publishable key. Both are safe to be public. Never add a secret key.
- `setup.sql` creates the database tables and access rules in Supabase.
- `ai-function.ts` is the optional Supabase Edge Function for the AI features.
- `SETUP.md` has the setup steps.

Recipes come from [HowToCook](https://github.com/Anduin2017/HowToCook) and [Public Domain Recipes](https://github.com/ronaldl29/public-domain-recipes), plus original ones.

## Publishing an update

1. Changes arrive as a pull request.
2. The owner reviews it and picks **Create a merge commit**, so the commit on `main` is theirs.
3. Netlify builds `main` and publishes the `site/` folder. Accounts and saved data live in Supabase and are not affected.

## Adding recipes
1. Write them in `content/new.txt` (format at the top of `content/add.py`).
2. `python3 content/add.py --check` lists duplicates, missing temperatures and unknown foods. Fix anything that is not a WARN.
3. `python3 content/add.py` adds them to the site and moves them to `content/quick.txt`.
4. `node content/check.js YYYY-MM-DD` shows how the diet and allergy filter reads the new ones.

Recipes added in the last three weeks appear under the New button on the Recipes tab.

## Recipe sources
- HowToCook (Unlicense), some steps translated and shortened
- Public Domain Recipes (Unlicense)
- UniTools World Recipes, theunitools.com, CC BY-SA 4.0. Recipes whose id starts with `u` are adapted from it (US wording and units) and stay under CC BY-SA 4.0.
- Recipes whose id starts with `n`, `o` or `s` were written for this app
