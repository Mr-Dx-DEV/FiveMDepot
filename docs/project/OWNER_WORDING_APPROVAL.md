# Wording for owner approval

17 December 2026. Exact customer texts of the [commerce candidate](COMMERCE_CANDIDATE.md). **MP25B.** The owner approved the fixed pricing notice and approved welcome and transactional wording in principle for local implementation. Legal approval, publication and hosted activation remain separate. Any change
to these texts changes the candidate and needs a new freeze.

`{order}` is the order ID. `{time}` is UTC in the form `2026-12-17T06:50:00.000Z`. All emails are plain text, without a greeting, images or
tracking.

## New order emails

| When | Subject | Text |
| --- | --- | --- |
| Payment confirmed | Your order is confirmed | We confirmed your order {order} at {time}. Check your account library for current access. The receipt comes from Tebex, who processed the payment. |
| Payment held for checking | Your order is being checked | Your order {order} was placed under review at {time}. Access through this order is on hold. Please do not pay for it again. |
| Dispute opened | Your order is in dispute | We recorded a dispute for order {order} at {time}. Access through this order is on hold. Tebex, who processed the payment, handles the dispute. |
| Order reopened | Your order is open again | Your order {order} was settled at {time}. Check your account library for current access. |
| Refunded | Your order was refunded | Your order {order} was refunded. This order provides no access as of {time}. The time your bank needs can vary. |
| Dispute lost | Your order was charged back | The payment of your order {order} was charged back. This order provides no access as of {time}. |

## Account emails

Only the `[Dev]` at the start of the subject was removed. The texts did not change.

| Subject | Text |
| --- | --- |
| Confirm your email | Open this link within 30 minutes, in the same browser: {link} If this was not you, you can ignore this email. |
| Your sign-in link | This single-use link works for 15 minutes, in the same browser: {link} If this was not you, you can ignore this email. |
| Confirm it is you | Confirm this account action within 15 minutes, in the same signed-in browser: {link} If this was not you, you can ignore this email. |
| New sign-in to your account | A new sign-in happened at {time} using {method}. |
| Account deletion scheduled | Deletion was requested at {time}. Data may be removed after {time}. Sign in to cancel. |
| Account deletion cancelled | The deletion request was cancelled at {time}. |

## Pricing page

The page and search description use the same words, with commerce enabled or disabled and with scripts unavailable.

> Plans and pricing. Subscription plans are not on sale yet. You can browse single products in the store.

The word “store” links to `/store`. The plan loader, prices, trial offers and inactive dashboard subscription controls have been removed. Plans and coupons remain deferred.

## Welcome page

**Welcome to FiveMDepot**

Plans are not on sale yet, so this page confirms no subscription and no payment.

The “Go to the store” link opens `/store`. This page remains excluded from indexing.

## Shared footer

Pricing, welcome, cart, checkout and the buyer dashboard use “Browse single products in the store.” as their static fallback. The shared storefront script supplies “Payment, tax and receipts are handled by Tebex.” for an enabled shop and “Catalogue preview. Purchases and downloads are unavailable.” for a disabled shop. Neither promises instant delivery or a subscription.
