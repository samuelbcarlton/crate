# Live trial approval and API credits

Milestone 3B leaves the preview on the deterministic mock. The trial is a separate local operator workflow for a fixed authored corpus, capped at approximately 30 requests and at most $2 of API consumption. No provider request or billing action was taken during this milestone.

## Check the credits benefit

OpenAI documents a credit benefit for eligible paid ChatGPT Pro plans. The subscription must have been active for at least seven days. The account must own the subscription and the receiving API organization, and the email addresses must match. Availability can depend on the rollout and country. The first grant is prorated, credits expire at the end of the billing period, and an API payment method is unnecessary with active credits. Crate has not verified account-specific eligibility or a grant. [OpenAI credit guide](https://developers.openai.com/api/docs/guides/chatgpt-api-credits) · [Eligibility and troubleshooting](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)

1. In ChatGPT, open **Settings → Billing** and look for the API credits benefit. Alternatively, sign in to API Platform with the same email, select the organization you own, and look under **Billing**.
2. When you are ready to activate the benefit, confirm the receiving organization. In that organization, verify the amount and expiry under **Billing → Credit grants**. If the offer or grant is missing, follow the official troubleshooting steps.
3. For the explicitly approved trial only, use a dedicated project in the credited organization. Allow only the trial model and Responses creation on a restricted project key. Enable a project hard spend limit if available, and keep automatic recharge off for a credit-only trial. Provider usage tracking can lag enforcement, so the trial's own admission boundaries still apply. [Project controls and key permissions](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

## Provide the key locally

After the separate live-trial approval, inject the restricted key as `OPENAI_API_KEY` into the local trial process using a secret manager or a shell with hidden input. Keep it out of the hosted preview, shell history, Git, and chat. Revoke the test key after reviewing the sanitized report and API Platform usage. [API key safety](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety)

The candidate model is `gpt-6.1-terra`. Current official standard rates are $1 per million uncached input tokens and $5 per million output tokens. Its model page lists the Free usage tier as unsupported. Confirm model access in the credited project before approving an invocation. A credit grant alone does not verify model access. The preview needs no provider key. [GPT-6.1 Terra pricing and capabilities](https://developers.openai.com/api/docs/models/gpt-6.1-terra)
