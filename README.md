<div align="center">

# ✦ DelicateStones ✦

### *Handmade beaded jewelry by DelicateStones*

●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●

<br>

[![Live Site](https://img.shields.io/badge/live_site-visit-b6893c?style=for-the-badge&logo=googlechrome&logoColor=white)](https://delicatestones.vercel.app/)
[![Instagram](https://img.shields.io/badge/instagram-@delicatestones__-e2c88f?style=for-the-badge&logo=instagram&logoColor=white&labelColor=b6893c)](https://www.instagram.com/delicatestones_/)
[![WhatsApp](https://img.shields.io/badge/whatsapp-message_DelicateStones-4c6a63?style=for-the-badge&logo=whatsapp&logoColor=white)](https://wa.me/923211782222)

</div>

<br>


> *Every piece is beaded one bead at a time — designed to elevate your daily style, from a quiet morning to a night out.*

<br>

●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●

<br>

https://github.com/user-attachments/assets/1b5c4b69-0a15-4a07-8890-ea61ef5065b8


<br>


## ✦ About

A website for the **DelicateStones** jewelry brand — showcasing the collection, taking orders through a cart and checkout, and linking straight to Instagram and WhatsApp. The storefront is plain HTML/JS with Firebase behind the shop; an optional Firebase Function sends new-order email notifications.

<br>

## ✦ Features

| | |
|---|---|
| **🪶 The Collection** | Bracelets, necklaces, earrings, and made-to-order pieces, presented cleanly |
| **🛒 Cart & Checkout** | Add pieces to a cart and finalise the order with cash on delivery or online payment — online payment hands the customer to WhatsApp to ask DelicateStones for account details |
| **🗂️ Store Owner Page** | `admin.html` — sign in to add and price pieces, approve orders, change the password, and manage email notifications and admin access; open it by clicking “DelicateStones” in the footer |
| **⭐ Verified Reviews** | Customers can review a delivered piece; reviews appear publicly after admin approval |
| **💬 One-Tap Questions** | Every product and the floating button open a pre-filled WhatsApp chat |
| **📸 Instagram Linked** | Direct links straight to the brand's Instagram profile |
| **🤖 Automated Support** | Instant answers on pricing, materials, shipping, and care — hands off to WhatsApp when needed |
| **📱 Fully Responsive** | Looks and works cleanly on mobile, tablet, and desktop |
| **🎨 Custom Design** | A beaded-motif signature style throughout — not a generic template |

<br>

●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●

<br>

## ✦ Built With

<div align="center">

![HTML5](https://img.shields.io/badge/HTML5-17140f?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-b6893c?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-4c6a63?style=flat-square&logo=javascript&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-hosted-e2c88f?style=flat-square&logo=github&logoColor=black)
![Firebase](https://img.shields.io/badge/Firebase-Firestore_+_Auth-17140f?style=flat-square&logo=firebase&logoColor=white)

</div>

No frontend frameworks or build step. Fonts are [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond) (display) and [Jost](https://fonts.google.com/specimen/Jost) (body), loaded from Google Fonts. The Firebase SDK loads from Google's CDN as ES modules. The optional order-email Cloud Function has its own Node.js dependencies in `functions/`.

<br>

## ✦ Project Structure

```
Delicate-Stones/
├── index.html              home page
├── collections.html        the shop — product grid, cart, reviews
├── admin.html              store owner page (linked from the footer)
├── firestore.rules         database security rules — paste into Firebase console
├── assets/
│   ├── css/shop.css          cart, checkout, modal and review styles
│   ├── js/
│   │   ├── firebase-config.js  ← your Firebase project settings go here
│   │   ├── store.js            database access, cart, orders, reviews
│   │   ├── cart-ui.js          cart drawer + checkout (all pages)
│   │   ├── collections.js      product grid, filters, reviews modal
│   │   ├── home.js             latest reviews on the home page
│   │   ├── admin.js            store owner dashboard
│   │   └── catalogue-seed.js   the original 45 pieces, for the first import
│   ├── Items/                product photos
│   └── newlogo.jpeg           brand logo
├── functions/
│   └── index.js                order email notifications and admin management
├── firebase.json               Firebase deployment configuration
└── README.md
```

<br>

## ✦ Running It Locally

No installation required.

```bash
git clone https://github.com/zainabsharif/Delicate-Stones.git
cd Delicate-Stones
```

Then use VS Code's **Live Server** extension: right-click `index.html` → **Open with Live Server**. (Opening the file directly with a `file://` address won't work — the shop scripts are ES modules, which browsers only load over `http://`.)

Until Firebase is configured, the site shows the original catalogue without prices, cart or reviews.

<br>

●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●

<br>

## ✦ Editing the Site

**Products, prices, orders and reviews are managed on `admin.html`**, not in the HTML. Page layout and copy live in `index.html` and `collections.html`:

| Section | What It Controls |
|---|---|
| `<style>` block | Colors, fonts, spacing — see the CSS variables at the top for the full palette |
| Nav | Logo, menu links (the cart button is added by `cart-ui.js`) |
| Hero | Headline, tagline, medallion graphic |
| `#bestsellers` | Best Sellers row on the home page (still hand-written) |
| `#reviews` | Filled with the latest verified reviews from the database |
| `#about` | Brand story and values |
| `#instagram` | Instagram preview grid and follow link |
| `#order` | The three-step ordering process |
| Footer | Contact details and links |

<br>

## ✦ Store Backend Setup (Firebase)

Set up Firebase Authentication and Firestore on the free **Spark** plan:

1. Go to [console.firebase.google.com](https://console.firebase.google.com) → **Add project** (Google Analytics not needed).
2. **Project settings → Your apps → Web (`</>`)** → register an app → copy the `firebaseConfig` values into `assets/js/firebase-config.js`.
3. **Build → Firestore Database → Create database** → production mode → pick a nearby region.
4. In Firestore's **Rules** tab, replace everything with the contents of `firestore.rules` → **Publish**.
5. **Build → Authentication → Get started → Email/Password** → enable it. In the **Users** tab, **Add user** with the store owner's email and a password, then copy that user's **User UID**.
6. Back in **Firestore → Data**: **Start collection** `admins` → Document ID = the UID → add any field (e.g. `name` = `DelicateStones`) → Save.
7. Optional hardening: **Authentication → Settings → User actions** → untick *Enable create (sign-up)* so nobody else can create accounts.
8. On the deployed site, click **DelicateStones** in the footer to open the store owner page and sign in. Go to **Products → Import starter catalogue**, then type a price next to each piece. Pieces without a price show *"Price on request"* and can't be added to the cart. You can also open `admin.html` directly while testing locally.
9. To receive new-order emails, open **Order emails** in the admin portal and enter one or more recipient addresses.
10. To add another admin, an existing admin enters their email in the portal's **Admins** tab and confirms **Approve & create account**. Only after that approval does the backend create the Firebase account (if needed), grant admin access, and email a secure password-setup link. This requires the Functions email setup below. Existing admins can be removed there, but the currently signed-in admin and the last remaining admin cannot be removed through the portal.

### Email delivery (order notices and admin invitations)

Order notifications and admin-invitation emails are sent by Firebase Cloud Functions through Resend; the browser never receives the Resend API key. These email features require the Firebase **Blaze** (pay-as-you-go) plan, Node.js 22, the Firebase CLI, and a sender domain verified with Resend.

1. Create a Resend API key and verify the sender domain in Resend.
2. From the repository root, install the function dependencies and store the API key as a Firebase secret:

   ```bash
   npm --prefix functions install
   firebase functions:secrets:set RESEND_API_KEY --project delicate-stones
   ```

3. Deploy the Firestore rules and function:

   ```bash
   firebase deploy --only firestore:rules,functions --project delicate-stones
   ```

   During deployment, set `ORDER_EMAIL_FROM` to a sender on the verified domain, for example `DelicateStones <orders@your-verified-domain.com>`.
4. In the admin portal's **Order emails** tab, add the addresses that should receive new-order summaries. Leave the list empty to disable order notifications. The deployment also enables admin account invitations in the **Admins** tab.

### How it works

| | |
|---|---|
| **Orders** | Checkout saves an order to the `orders` collection (status *New*, unpaid). Only the store owner can read orders — they contain phone numbers and addresses. |
| **Order email notifications** | A Cloud Function sends new-order summaries to the addresses in the admin-only `settings/orderNotifications` document. Configure the Resend secret and verified sender before deploying the function. |
| **Online payment** | After ordering, the customer gets a button that opens WhatsApp to DelicateStones with the order number, items, total, and a request for account details. The customer taps Send — a website can't send WhatsApp messages on its own without the paid WhatsApp Business API. |
| **Order status** | On `admin.html`: *Approve* → *Mark delivered*, and *Mark paid* / *Mark unpaid* at any time. *Cancel* before delivery. |
| **Reviews** | Marking an order delivered records which pieces that phone number bought. The review form asks for the phone number used to order; the database rules refuse any review that doesn't match a delivered purchase, and allow one review per piece per customer. New star-rated reviews and text feedback appear publicly only after admin approval. Older reviews without an approval status appear in the admin queue until approved. |
| **Photos** | Photos uploaded on `admin.html` are shrunk and stored inside the product record, because file storage isn't on the free plan. You can also type a path such as `./assets/Items/Bracelets/…jpeg` for photos committed to the repo. |

<br>

## ✦ Deployment

Hosted with **GitHub Pages**, served directly from the `main` branch. Every push to `main` updates the live site within a minute or two — no manual deploy step.

To deploy your own copy:

```
1. Fork or clone this repo
2. Push to your own GitHub repository
3. Settings → Pages → Source → Deploy from a branch → main / root
4. Live at https://<your-username>.github.io/<repo-name>/
```

<br>

●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●&nbsp;&nbsp;●&nbsp;&nbsp;○&nbsp;&nbsp;●

<br>

<div align="center">

*Made to order, one bead at a time.*

**— DelicateStones**

</div>
