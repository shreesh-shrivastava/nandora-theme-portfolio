# Nandora — Shopify Theme

A custom, mobile-first Shopify Online Store 2.0 theme built for **Nandora**, a women's clothing brand from India — *"Clothes for a brighter you."*

**Live store:** [nandoraofficial.com](https://nandoraofficial.com)

Most of the brand's customers shop on their phones, so every page is designed at phone width first and scaled up for desktop. The theme replaced an earlier store design that had layout bugs on mobile (overlapping header, invisible text, content wider than the screen).

## Highlights

- **Mood card swipers** — stacked, arch-shaped photo cards per shopping mood; swipe, loop and auto-advance, written in plain JavaScript with pointer events
- **Reels** — vertical videos that autoplay muted in view, with a one-tap sound toggle that persists, and a full-screen viewer
- **Tap-to-zoom product photos** — full-screen viewer with pinch and double-tap zoom, swipe between photos, closes with the phone's back gesture
- **Ajax bag drawer** — add to bag, change quantity and remove without page reloads, using Shopify's Cart API
- **No frameworks, no build step** — Liquid, CSS and vanilla JS only

## Features

**Storefront**
- Floating "glass" pill header that hides on scroll down and returns on scroll up
- Slide-in menu drawer, search dialog and slide-in bag (cart) drawer
- Hand-drawn botanical stems that gently sway, drawn in the style of the brand's logo (switched off automatically for visitors who prefer reduced motion)
- Hero banner with soft leaf-shadow overlay
- **Shop by mood**: one stacked-card swiper per mood (Coffee Date, Weekend Plans, Girls' Night, Just Because) — arch-shaped cards, swipe left/right, loops, auto-advances, pauses on touch
- **Reels** row: vertical videos play muted on screen, tap-for-sound that stays on, full-screen reel viewer with "Shop this look"
- Product grid with swipeable photos per card, wishlist hearts and quick add
- Instagram strip, WhatsApp catalogue band, trust badges

**Product page**
- Full-shape photo gallery with swipe dots
- Tap a photo → full-screen viewer with pinch / double-tap zoom and a photo counter (closes with the phone's back gesture)
- Size chips that cross out sold-out sizes; "Select a size" until a size is chosen
- Sticky "Add to bag" bar on phones
- Colour swatches linking separate products of the same design (via product tags)
- Size guide in a bottom sheet, "Ask about this on WhatsApp" button
- Product structured data for search engines

**Other pages**
Collection (filter & sort bottom sheet), bag, wishlist (saved on the device), search, blog, contact, 404, password/coming-soon and gift card pages.

## Tech

- Shopify Liquid, Online Store 2.0 JSON templates, section groups
- Vanilla JavaScript (no frameworks, no build step) — `assets/global.js`
- Plain CSS with theme-setting colour variables — `assets/base.css`
- Shopify Ajax Cart API (`/cart/add.js`, `/cart/change.js`, `/cart.js`)
- Native `<dialog>` for drawers, sheets and viewers
- Fonts: Cormorant Garamond + Jost (Google Fonts)

## Structure

```
assets/      CSS, JS, logo images
config/      theme settings schema + current settings
layout/      theme.liquid, password.liquid
locales/     all storefront text (en)
sections/    homepage sections, product/collection/cart pages, header/footer
snippets/    reusable parts: product card, price, swatches, icons, stems, cart drawer
templates/   JSON page templates
tools/       validate_theme.py — offline structural checker for the theme
docs/        launch guide
```

## Working on the theme

With [Shopify CLI](https://shopify.dev/docs/storefronts/themes/tools/cli) installed:

```bash
shopify theme dev --store <store>.myshopify.com   # live local preview
shopify theme check                                # Shopify's official linter
python3 tools/validate_theme.py .                  # quick offline structure check
```

To deploy, zip the theme folders (`assets config layout locales sections snippets templates`) and upload in **Online Store → Themes → Import → Upload zip file**, or use `shopify theme push`.

## Store setup notes

- **Colour swatches**: tag each colour of a design with the same `family:<name>`, plus `swatch:#hex` and optionally `colour:<name>`.
- **Moods**: link each mood in *Shop by mood* to a collection; its product photos fill that swiper.
- **Reels**: upload vertical videos in the *Reels* section; optionally pick the product shown.
- **Wishlist**: create a page using the `page.wishlist` template and select it in the Header settings.

## License

All rights reserved. The Nandora name, logo and brand assets belong to Nandora and may not be reused.
