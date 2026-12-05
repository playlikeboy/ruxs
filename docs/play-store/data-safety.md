# Google Play: Data safety, content rating and audience answers (draft)

Draft answers for Play Console → Policy → App content. They were worked out from the code and the published privacy policy (`src/app/(marketing)/privacy/page.tsx`, `src/db/schema/`), not from a template. The owner is the one who declares them: read each section and change anything that no longer matches the app.

The Android app is a WebView of ruxs.in, so what the site collects is what the app collects. Play counts data from "a webview which has been opened from your app".

## 1. Blocker: account deletion

Play requires any app with account creation to offer account deletion in two places: a path inside the app, and a web page whose URL you enter in the Data safety form.

**RUXs has neither today.** The privacy policy says account data is deleted within 30 days of a request, and requests go to adminruxs@gmail.com. There is no "Delete account" entry in the app (`/app/account`), no dedicated web page, and client-side deletion is switched off in the Hexclave project.

What Play accepts, and the smallest change that satisfies it:

1. A public page, for example `https://ruxs.in/delete-account`, that names RUXs, says how to ask for deletion (a form, or the email address with what to include), what is deleted, what is kept and for how long (order, payment and bill records kept as tax law requires), and that it takes up to 30 days. An email or form process is allowed. The page must work without opening the app.
2. A clearly visible "Delete account" row in `/app/account` that links to that page or starts the request.
3. Enter the page URL in the Data safety form under "Data deletion".

Do not submit for production review before this exists. Until then, answer the deletion questions as below only once the page is live.

## 2. Data safety form

### Overview questions

| Question | Answer |
| --- | --- |
| Does your app collect or share any of the required user data types? | Yes |
| Is all of the user data collected by your app encrypted in transit? | Yes (HTTPS only; the app blocks cleartext traffic) |
| Do you provide a way for users to request that their data is deleted? | Yes, once the page in section 1 is live. Enter its URL |
| Which account creation methods does the app support? | Username and password; username and other authentication (email code, passkey); OAuth (Google) |
| Delete account URL | The page from section 1 |
| Can users delete some data without deleting the account? | Optional. Answer Yes only if you want to commit to it; child profiles and addresses can be edited or removed by the user or on request |

### Data types

"Collected" means it leaves the device and reaches RUXs. For every row: processed ephemerally: **No**. Purposes are Play's own labels.

| Data type | Collected | Required or optional | Purposes | Where it comes from |
| --- | --- | --- | --- | --- |
| Name | Yes | Required | App functionality, Account management | Household profile (`consumers.name`) |
| Email address | Yes | Required | App functionality, Account management | Sign-in through Hexclave; order updates |
| Phone number | Yes | Required | App functionality | Household profile, needed to place an order |
| Address | Yes | Required | App functionality | Society, tower, floor, flat, landmark, area, city |
| User IDs | Yes | Required | App functionality, Account management | The Hexclave user id that keys every record |
| Other personal info | Yes | Optional | App functionality | A child's name, birth date or year, school class and notes, entered by a parent for class bookings |
| Health info | Yes | Optional | App functionality | Only because the child profile's free-text notes invite allergies. See decision A |
| Approximate location | Yes | Optional | App functionality | "Use my location", and the IP-based first guess, to list nearby providers |
| Precise location | Yes | Optional | App functionality | GPS point saved with the household profile when the user allows it |
| Purchase history | Yes | Required | App functionality | Orders, plans, bookings, bills and payment status |
| Other in-app messages | Yes | Optional | App functionality | Support tickets |
| Other user-generated content | Yes | Optional | App functionality | Reviews and ratings of providers, classes and Store products; delivery notes |
| Photos | Yes | Optional | App functionality | Photos uploaded by merchants for their catalogue. Households are not asked for photos |
| App interactions | Yes | Required | Analytics | Cloudflare Web Analytics page views (no advertising use, no cross-site tracking). See decision B |

Not collected by the Android app:

| Data type | Why not |
| --- | --- |
| User payment info (card numbers, UPI details) | Entered on Razorpay's checkout and never visible to RUXs. Play's rule: you need not declare what a payment service collects directly when the app never accesses it. RUXs stores only the payment reference, amount and status, which is Purchase history |
| Device or other IDs | None read. Web push subscriptions exist on the website, but Android WebView has no Web Push, so the app registers none |
| Contacts, calendar, SMS, call logs, installed apps, files, audio, video | Not requested and not accessible |
| Crash logs, diagnostics | No crash or performance SDK in the app |
| In-app search history | Search terms are used to answer the search and are not stored against the user |

### Data sharing

Play's definition of sharing leaves out transfers to service providers working for you, and transfers a user starts themselves.

- Cloudflare (hosting), Hexclave (sign-in) and Razorpay (payments) are service providers: not sharing.
- The provider a household orders from or books with receives the name, address, phone number and order, or the child's details for a booking. The user starts this by ordering or booking, and the privacy policy says so: Play treats it as user-initiated, not sharing.

**Draft answer: no data is shared with third parties.** See decision C before you settle on it.

### Decisions for the owner

- **A. Health info.** The child profile has an optional free-text notes field described as "allergies, interests, learning style". Declaring Health info (optional, App functionality) is the cautious answer and is what this draft does. The alternative is to treat the notes as "Other personal info" only.
- **B. Analytics.** The site loads Cloudflare Web Analytics. It is cookieless and not tied to an account, but page views do leave the device. Declaring App interactions for Analytics is the cautious answer. If Web Analytics is turned off in Cloudflare, remove the row.
- **C. Sharing with providers.** The draft relies on the user-initiated exemption. If you would rather over-declare, mark Name, Address, Phone number and Other personal info as shared for App functionality.

## 3. Privacy policy

URL: `https://ruxs.in/privacy`. It already covers what is collected, why, who receives it, retention, children's data and the DPDP Act rights. Two additions would help review:

- a sentence that the same policy covers the RUXs Android app, and
- a link to the account deletion page from section 1.

## 4. Ads

**No, the app does not contain ads.** There is no ad SDK and the privacy policy rules out advertising trackers.

## 5. App access (sign-in needed for review)

Almost every screen needs an account, so Play's reviewers need one.

- Choose "All or some functionality is restricted".
- Create a reviewer account with **email and password** (reviewers cannot receive an email code or use your Google account). Give the email, the password, and one line: "Open the app, choose Email & Password, sign in."
- Give the account a saved address in an area that has providers, so the reviewer sees real screens and not an empty state.
- Add: "Payments are for physical goods and services and go through Razorpay. No purchase is needed to review the app."

## 6. Target audience and content

| Question | Answer |
| --- | --- |
| Target age groups | **18 and over** only |
| Does the app appeal to children? | **No.** See the statement below |
| Is the store listing aimed at children? | No |

Statement to keep on file, and to use if review asks:

> RUXs is a service for parents, guardians and other adults who arrange classes, learning kits and household services. Accounts are for adults. Children do not sign in, are not shown content, and cannot use the app themselves: a parent or guardian enters a child's first name and age only to make a class booking. The app has no ads and no games, and is not designed for use by children.

Why this matters: the listing mentions children and uses friendly artwork, which can trigger a Families policy check. Choosing an under-18 age group would put the app under the Families policy (teacher-approved content rules, ad restrictions, extra data rules). Choose 18 and over, do not join "Designed for Families", and keep "Made for kids" off on the YouTube video.

## 7. Content rating questionnaire (IARC)

| Question | Answer |
| --- | --- |
| Category | All other app types (utility, productivity, communication or other) |
| Violence, blood, fear | No |
| Sexual content, nudity | No |
| Profanity or crude humour | No |
| Drugs, alcohol, tobacco | No |
| Gambling, simulated gambling | No |
| Can users interact or exchange content? | **Yes.** Users write public reviews of providers, classes and products, and send support messages. Reviews can be reported from the app ("Report this review") |
| Does the app share the user's current location with other users? | No. A delivery address goes to the provider the user orders from; live location is not shown to anyone |
| Does the app allow purchases of digital goods? | No. Purchases are physical goods and real-world services |
| Is it a news app, or a web browser? | No |

Expected rating: Everyone / 3+. The rating is about content. It does not change the 18-and-over audience answer in section 6.

## 8. Other declarations

| Declaration | Answer |
| --- | --- |
| Government app | No |
| Financial features | None. Paying for an order through Razorpay is not a financial product |
| Health apps | No health features. The app lists fitness trainers and physiotherapists as bookable services; it gives no medical advice and tracks no health data |
| News app | No |
| COVID-19 contact tracing | No |
| Advertising ID | Not used. The manifest does not request `AD_ID` |
| Payments policy | Physical goods and services, so Google Play Billing does not apply |
| User-generated content | Reviews. Each review has a report button; keep moderating reports. The terms page does not mention user reviews yet: add a short clause on what may be posted and that RUXs can remove it |

## 9. Permissions the app requests

| Permission | Why | When the user sees a prompt |
| --- | --- | --- |
| `INTERNET` | The app is the live site | Never |
| `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` | "Use my location" to list nearby providers | When the site asks for the location. The user can refuse and type an address instead |

No background location, camera, microphone, contacts, storage or notification permission is requested. Location is foreground only, so Play's background-location declaration does not apply.

One thing to watch: the household home screen asks for the location on first open. Play prefers the prompt to follow a clear user action. If review raises it, change the site to ask only when the user taps the location chip.
