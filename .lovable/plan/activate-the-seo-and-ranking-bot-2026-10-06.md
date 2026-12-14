# Activate the SEO and ranking bot

## What will be built
- Correct the bot’s AI model and ensure approved article refreshes request indexing for the article itself, not the homepage.
- Finish the 8:00 AM IST pulse with a once-per-day schedule and safe, retryable delivery.
- Connect Telegram and Google Search Console through the supported project connections, then switch the bot’s calls to those connections.
- Keep the existing safety rules: only existing published pages, unchanged URLs, no invented facts, and no site changes before an owner approves.
- Verify bot commands, approval buttons, daily pulse, and indexing behavior before calling the bot live.

## Activation gates
- Telegram and Google Search Console connections must be linked first; neither is currently available to this project.
- The owner’s Telegram ID must be confirmed before adding it to the approved-admin list. The bot should reveal the ID only after Telegram delivery is working.
- The webhook must be registered and authenticated before the live test. Until these gates are satisfied, no claim will be made that the bot is live.

## Technical details
- Keep the current shared Telegram webhook and use the Telegram connector for bot API requests; use the Google Search Console connector for performance data.
- Schedule the pulse for 08:00 India time (02:30 UTC), protected against duplicate daily sends.
- Test reporting and refresh proposal paths, ensure Skip leaves content untouched, and verify that Apply updates only the selected article and requests re-indexing for its article URL.
