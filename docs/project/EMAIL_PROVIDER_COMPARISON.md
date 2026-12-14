# Transactional email provider comparison (D6)

**Research only · 14 December 2026.** No provider account, DNS record or API key was created.
Prices are USD from the cited pages on 14 December 2026.

## 1. Requirements

- HTTPS API callable with `fetch` from a Worker (SMTP sockets are not used).
- Custom sending domain with SPF, DKIM and DMARC alignment.
- Reliable delivery of verification, magic-link, reset and security emails; separate stream or
  subdomain for later product-update mail.
- Bounce and complaint handling (webhook or suppression list).
- Free or low-cost at launch, predictable cost to 100,000 MAU.
- Usable by a Bangladesh-based operator without a registered company, until Kwelq is incorporated.

## 2. Comparison

| Provider | Free allowance | Entry paid plan | Workers fit | Notes | Evidence |
|---|---|---|---|---|---|
| **Resend** | 3,000 per month, **100 per day**, 3 domains | Pro USD 20 for 50,000 (no daily limit), USD 35 for 100,000; overage USD 0.90 per 1,000 | REST API over HTTPS; works with `fetch` by design (official Workers guide not checked) | DKIM, SPF and DMARC listed on every plan; domain verification required to send | **Confirmed** [pricing](https://resend.com/pricing), [domains](https://resend.com/docs/dashboard/domains/introduction) |
| **Cloudflare Email Service** (Email Sending) | Free plan sends **only to verified destination addresses** | Workers Paid: 3,000 per month included, then USD 0.35 per 1,000 | Native Worker binding, REST API and SMTP; same account and DNS zone | Still labelled **Beta** | **Confirmed** [overview](https://developers.cloudflare.com/email-service/), [pricing](https://developers.cloudflare.com/email-service/platform/pricing/) |
| **Mailgun** | 3,000 per month, 100 per day, 1 domain, 1-day logs | Basic from USD 15 for 10,000; Foundation USD 35 for 50,000 | HTTPS API | Overage from USD 1.80 per 1,000 on Basic | **Confirmed** [pricing](https://www.mailgun.com/pricing/) |
| **Postmark** | 100 per month (developer) | Basic USD 15 for 10,000; overage USD 1.80 per 1,000 | HTTPS API | Strong transactional reputation; no PayPal | **Confirmed** [pricing](https://postmarkapp.com/pricing). Account approval process **Unverified** |
| **Amazon SES** | No standing SES allowance shown; new AWS customers receive Free Tier credits | À la carte USD 0.10 per 1,000; new accounts default to the Essentials plan (USD 0.16 per 1,000) from 21 July 2026 | HTTPS API with AWS SigV4 signing (needs a signing library or hand-built signing in the Worker) | Starts in sandbox: verified recipients only, 200 per 24 hours, 1 per second; production access reviewed by AWS within about 96 hours | **Confirmed** [pricing](https://aws.amazon.com/ses/pricing/), [production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html) |
| **Brevo** | **Unverified** (the pricing page did not render) | **Unverified** | HTTPS API | Commonly reported free tier of 300 per day with Brevo branding; confirm before considering | Not confirmed |

### Domain authentication

All shortlisted providers require a verified sending domain. Plan per environment:

| Environment | Sender | DNS |
|---|---|---|
| Development and preview | `no-reply@dev-mail.fivemdepot.com` (proposal) | Provider SPF include and DKIM records on the `dev-mail` subdomain; `_dmarc.dev-mail` with `p=none` and aggregate reporting |
| Production (later) | `no-reply@mail.fivemdepot.com` (proposal) | Same pattern on `mail`; DMARC moves from `p=none` to `p=quarantine` after two clean weeks of reports, then `p=reject` |
| Future marketing or product updates | separate subdomain such as `news.fivemdepot.com` | Keeps promotional reputation away from account email |

Sending from subdomains isolates reputation and keeps the apex domain's existing records untouched.
Every DNS change needs separate owner approval. A future Kwelq domain is configured the same way;
`EMAIL_FROM` is a variable so the brand can change without code.

### Bangladesh-based operator and company requirements

None of the pages read states a country restriction or a company requirement. **Unverified for all
providers.** Practical points for the owner to check during sign-up, without sharing card details in
chat:

- Paid plans are charged to an international payment card; confirm the card is accepted before
  relying on a paid tier.
- Providers may review new accounts, use case and website. Have the public website, privacy policy
  and a description of transactional use ready (relevant to D9 public identity).
- Amazon SES production access explicitly asks for website, use case and bounce and complaint
  handling.

## 3. Recommendation

**Primary: Resend.** GA service, works on Workers Free with `fetch`, the free tier covers development
and an early launch, the Pro tier is flat-priced to 50,000 emails, and the project already drafted its
setup in [PHASE4_PREREQUISITES](PHASE4_PREREQUISITES.md#3-owner-setup-after-decisions-and-authorization).

**Fallback: Cloudflare Email Service**, once Workers Paid is approved. No new vendor, native binding,
lowest marginal price (USD 0.35 per 1,000), DNS in the same Cloudflare zone. Not chosen as primary
while it is Beta, because verification and recovery mail is critical.

If Paid is not approved, the fallback becomes **Postmark** (paid from the first real volume) or
**Amazon SES** (cheapest at volume, but sandbox exit, SigV4 signing and AWS account management add
work). The AWS documentation tools were not available in this session, so SES availability in the
owner's AWS Region was not checked.

Implementation: a `MailSender` interface in `worker/src/lib/mail.ts` with a Resend adapter, a
Cloudflare adapter and a capturing adapter for tests. Failover to the fallback happens only on
provider 5xx or timeout, never on 4xx (bad address), and every send is idempotent per token id.

## 4. Email catalogue

| Email | Trigger | Phase | Category | Contains a token |
|---|---|---|---|---|
| Email verification | Registration, resend | 4F | Account (critical) | Yes, 24 hours |
| Account already exists | Registration with a known address | 4F | Account (critical) | Sign-in and reset links |
| Magic link | Passwordless sign-in | 4F | Account (critical) | Yes, 15 minutes |
| Password reset | Forgot password | 4F | Account (critical) | Yes, 30 minutes |
| Password changed or reset | After change | 4F | Security alert | No |
| Welcome | First verification | 4F | Account | No |
| New sign-in notification | Sign-in from a new device or country (optional per user, OD-17) | 4G | Security alert | No |
| Email change | To new address (confirm) and old address (notice and cancel) | 4G | Security alert | Yes, 24 hours |
| Provider linked or unlinked, passkey added or removed, MFA changed | Account settings | 4G/4H | Security alert | No |
| Staff role granted or removed | Admin action | 4H | Security alert to all owners | No |
| Purchase confirmation | Tebex webhook | Phase 5 | Commerce | No |
| Product update notifications | New version published, opt-in only | Phase 6/8 | Product updates (separate subdomain, unsubscribe link) | No |

Content rules: plain text plus simple HTML, no tracking pixels or click tracking on account emails
(tracking rewrites token links), links built only from `SITE_ORIGIN`, the requesting IP's country
and time in security alerts but never the full IP, and no personal data beyond the display name.
