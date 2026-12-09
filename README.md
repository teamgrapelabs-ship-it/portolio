# GrapeLabs AI portfolio

A static site. One link: the laptop layout shows on screens wider than 820px, the mobile layout on phones.

## Deploy on Vercel
1. Import this repo in Vercel (Add New → Project).
2. Framework preset: **Other**. No build command, output directory is the repo root.
3. Deploy.

## Run locally
Any static server works, for example `npx serve .` then open http://localhost:3000.
(Opening index.html straight from disk won't work, because the page loads its parts with fetch.)

## Structure
- `index.html` picks the layout and scales it to the screen.
- `dc.js` is a small runtime that renders the `.dc.html` components.
- `components/` holds every section: `Portfolio4` (laptop page), `MobileSite` (phone page), `PortfolioTop` (feed + numbers toggle), `FeedTop`, `MobileNum`, and one walkthrough per project.
- `assets/` holds the logos.
