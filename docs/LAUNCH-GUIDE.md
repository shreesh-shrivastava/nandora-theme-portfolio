# Nandora: Launch Guide

How to take the Nandora theme from a zip file to a live, secure store at your own domain.
Prices and rules below were checked in October 2026. Re-check them on the official pages before you pay for anything.

---

## 0. Who does what

| Shopify handles (you can't break it) | You handle |
|---|---|
| Hosting, uptime, HTTPS/SSL certificate | Account security (2FA, staff access) |
| Checkout page and card/UPI data (PCI DSS) | Payment gateway KYC (Razorpay) |
| DDoS protection, server patching, backups of store data | Policies, GST, product data |
| Customer login (new customer accounts, passwordless) | Domain purchase and DNS |

Card and UPI details are never entered on the theme. They only go through Shopify's checkout and the payment gateway, so the theme is never in a position to leak payment data.

---

## 1. Business paperwork (start this first, it takes the longest)

- **PAN + bank account** in the name of the business owner (your sister) or the business.
- **GST:** under CGST Act s.24, *any inter-state sale of goods* requires GST registration, whatever the turnover. If Nandora will ship outside her home state (it almost certainly will), she needs a GSTIN before selling there. Ask a CA to confirm and to file the registration. It's cheap, and it's the step people most often get wrong.
- **Udyam (MSME) registration:** free, optional, helps with Razorpay KYC and bank accounts.

## 2. Create the Shopify store

1. Sign up at **shopify.com/in** **with your sister's email**, so she owns the store. Add yourself later as a staff member.
2. Plan: **Basic** is enough to start. Check the live price on shopify.com/in/pricing. In Oct 2026 it was about ₹1,499/month (billed yearly is cheaper), **plus 18% GST**.
3. Store currency: **INR**. Store address: the business address.

## 3. Lock down the account (do this before adding anything)

- [ ] Turn on **two-step authentication** (authenticator app, not SMS) for the owner, and for every staff account.
- [ ] Add yourself as **staff** with only the permissions you need (Themes, Products). Don't share the owner login.
- [ ] Use a unique password from a password manager.
- [ ] Settings → Customer accounts → **New customer accounts** (passwordless email code, nothing for attackers to steal).
- [ ] Keep the store **password-protected** (Online Store → Preferences) until launch day. The theme includes a branded "coming soon" page with email capture.
- [ ] Only install apps from the Shopify App Store with good reviews. Every app gets access to the store's data.

## 4. Install the theme

1. Online Store → Themes → **Add theme → Upload zip file** → choose `nandora-shopify-theme.zip`.
2. Click **Customize** (don't publish yet).
3. **Theme settings** (gear icon):
   - *Logo & favicon*: upload the logo (PNG/SVG with transparent background) and set its width.
   - *Brand colours*: enter Nandora's hex codes (background, text, accent for buttons).
   - *Typography*: pick fonts close to the brand. They're served from Shopify's CDN, so it's fast and there are no licence issues.
   - *Social media*: Instagram URL, WhatsApp number (e.g. `919876543210`).
4. Publish only after the checklist in step 9 passes.

**Developer tip:** install Shopify CLI on your laptop (`npm i -g @shopify/cli`) and run `shopify theme check` inside the theme folder for Shopify's official lint, and `shopify theme dev --store <store>.myshopify.com` for live editing with hot reload. Keep the theme in a **private** GitHub repo, and use Online Store → Themes → *Connect from GitHub* so every change is version-controlled.

## 5. Products and navigation

- **Products:** title, description, price, compare-at price (for sales), **Size** as an option (XS–XXL), **SKU**, inventory tracking ON, weight (for shipping rates).
- **Photos:** portrait **3:4** (e.g. 1500×2000px), the same background for every product, 4–6 images each. Write alt text (e.g. "Ivory chanderi kurta, front view").
- **HSN code** on each product for GST (apparel is chapter 61/62; ask the CA for the exact codes and rate slabs).
- **Collections:** New In, Kurtas & Sets, Dresses, Co-ords (automated collections by tag/type save time).
- **Menus** (Online Store → Navigation):
  - `main-menu`: New In, Kurtas (with a dropdown), Dresses, Co-ords, Our Story
  - `footer`: Contact, Shipping, Returns & Exchanges, Size Guide, Track Order
- **Pages:** Our Story, Size Guide (a table works well), Contact (choose the template **page.contact**, which adds the contact form).
- **Filters:** install the free **Shopify Search & Discovery** app and enable Size, Price, Availability and Colour filters. The collection page shows them automatically.

## 6. Payments (India)

Shopify Payments isn't available in India, so you need a third-party gateway.

1. Create a **Razorpay** account, then complete KYC (PAN, bank, GSTIN if you have one, business proof).
2. Shopify → Settings → Payments → **Add payment method** → find Razorpay (the official app is "All-in-one Razorpay Payment Gateway") → connect.
3. Fees to budget: Razorpay's standard rate is about **2% + GST per transaction**. On the Basic plan, Shopify *may* also charge its own transaction fee when you use an external gateway, so check Settings → Plan.
4. **Cash on Delivery:** Settings → Payments → Manual payment methods → COD. For clothing in India it's worth offering, maybe with a minimum order value.
5. **Test:** put the gateway in test mode, place 2–3 test orders (UPI + card), then refund and cancel them. Switch to live mode.

## 7. Shipping, taxes, policies

- **Shipping:** Settings → Shipping and delivery. Simplest setup: free above ₹1,999 and a flat rate below (match the announcement bar text). Use **Shiprocket** or **Delhivery** apps for courier pickup, tracking and COD remittance.
- **Taxes:** Settings → Taxes and duties. Clothing GST is slab-based on price, so set it up with your CA. Turn on "All prices include tax" if your prices are tax-inclusive (the theme then shows "Inclusive of all taxes").
- **Policies** (Settings → Policies): Refund, Privacy, Terms of Service, Shipping, Contact info. Shopify can generate templates, which you then edit to match real practice (e.g. "7-day returns, unworn with tags"). These are legally required for payment gateway approval, and the footer links to them automatically.
- **Privacy:** India's DPDP Act applies to customer data. Only collect what you need, and keep the privacy policy accurate about which apps get customer data.

## 8. Domain

1. Buy **nandora.in** (or .com) directly through Shopify (Settings → Domains → Buy), the easiest option with auto-renewal and no DNS work. Or buy it from a registrar like GoDaddy, Namecheap or Cloudflare and *Connect existing domain*.
2. If you bought it elsewhere: an **A record** `@` → Shopify's IP and a **CNAME** `www` → `shops.myshopify.com` (Shopify shows the exact values on the connect screen).
3. Set it as the **primary domain**. SSL is issued automatically, usually within 48 hours.
4. **Turn on auto-renew** and **registrar lock**, and enable 2FA at the registrar. An expired domain is the most common way small brands "go down".
5. Business email (e.g. hello@nandora.in): Google Workspace or Zoho Mail. Add their MX/SPF/DKIM records so order emails don't land in spam.

## 9. Pre-launch checklist

- [ ] Place a real order with ₹1 product / UPI on live mode, then refund it
- [ ] Order confirmation email arrives, shows the Nandora logo (Settings → Notifications → customize)
- [ ] Test on a real Android phone + iPhone: menu, size selection, sold-out sizes crossed out, add to bag, cart, checkout
- [ ] Every product has photos, price, sizes, alt text
- [ ] All footer links work; policies filled in
- [ ] Contact form sends to the right inbox
- [ ] Newsletter signup shows in Customers (tag `newsletter`)
- [ ] Preferences: homepage title + meta description written; social sharing image uploaded (Theme settings → Share image)
- [ ] Connect **Google Search Console** and submit `https://nandora.in/sitemap.xml`
- [ ] Remove the store password → **live** 🎉

## 10. After launch

- Check Shopify **Analytics** weekly (conversion rate, top products, abandoned checkouts).
- Turn on **abandoned checkout emails** (Settings → Notifications).
- Review **staff accounts and apps** every few months and remove anything unused.
- Before editing the theme: **Duplicate** the live theme first, edit the copy, then publish. You can roll back in one click.

---

### What's in the theme

Header (sticky, dropdown menus, mobile menu, search, account, bag count) · announcement bar · hero banner (separate mobile image) · trust badges · featured collection · shop-by-category tiles · image with text · rich text · email signup · footer with policies + payment icons · product page (gallery, size/colour picker that greys out sold-out sizes, size-guide popout, quantity, add-to-bag without page reload, Buy-it-now, WhatsApp enquiry button, accordions, Google Product structured data) · related products · collection page (filters, sort, pagination) · cart (notes, discounts, express checkout) · search · blog · contact · 404 · password/coming-soon page · gift card page.

Everything is editable in the theme editor with no code. Section order, text, images and colours can all be changed by your sister.
