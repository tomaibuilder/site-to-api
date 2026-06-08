# Use it responsibly

This tool is powerful because it drives a real, logged-in browser. That power comes with a few
rules. Follow them — both to stay out of trouble and to keep the tool working.

## Do

- **Use your own accounts.** Log into sites *you* own or are a legitimate member of.
- **Pull data you're allowed to see.** If you can see it logged in, you can usually collect it
  for your own use. Public data and your own data are the safest ground.
- **Respect rate limits.** Add `waitFor` / `scroll` delays. Slow and human-like beats fast and
  banned. Don't loop a scheduled recipe every minute.
- **Check the site's Terms of Service.** Some sites prohibit automated access. That's on you.
- **Store tokens in `.env`.** It's git-ignored. Never commit credentials or saved profiles.

## Don't

- **Don't resell or redistribute** scraped data you don't have rights to.
- **Don't scrape personal data at scale** for outreach in ways that break GDPR/CCPA or platform
  rules.
- **Don't hammer** a site or run dozens of parallel sessions against one target.
- **Don't automate purchases, payments, or destructive actions.** The shipped Instagram recipe
  deliberately stops at the landing-page link for this reason.

## Reality check

Site DOMs change. Class names get obfuscated. A recipe that worked last month may return zero
rows today — that's normal. When it happens, ask Claude (via the `site-to-api` skill) to re-open
the page, read the current markup, and rewrite the selectors. The self-verify loop is built for
exactly this.

You are responsible for how you use this. The authors and Browserless are not liable for misuse.
