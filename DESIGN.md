---
version: mud-buddy-1.0
name: Mud Buddy Design System
description: A homeowner-first browser-local water utility app using Dan's Design.md direction: Claude-like warmth, X/xAI restraint, Linear precision, and an EBMUD-adjacent civic-water palette.
colors:
  ink: "#121417"
  near-black: "#141413"
  graphite: "#2D333B"
  charcoal-warm: "#3D3D3A"
  slate: "#5D6978"
  stone: "#87867F"
  mist: "#E7EBEF"
  parchment: "#F5F4ED"
  ivory: "#FAF9F5"
  paper: "#F8F7F3"
  porcelain: "#FFFFFF"
  utility-blue: "#006DAA"
  utility-blue-dark: "#004B73"
  reservoir: "#004B73"
  aqua: "#3CBAC6"
  mint: "#1A8F7A"
  amber: "#D89A00"
  coral: "#C84A3A"
typography:
  family: "Inter, ui-sans-serif, system-ui, sans-serif"
  display: "700 48px/1.04 Inter"
  h1: "700 40px/1.08 Inter"
  h2: "680 28px/1.12 Inter"
  h3: "650 19px/1.24 Inter"
  body: "400 15px/1.55 Inter"
  label: "650 13px/1.3 Inter"
rounded:
  sm: 6px
  md: 8px
  lg: 12px
  full: 9999px
  glass: 24px
  glass-control: 16px
glass:
  backdrop: reservoir, utility-blue, aqua blended with porcelain, porcelain
  surface: porcelain at 88% opacity
  border: porcelain at 72% opacity
  refraction: blur(20px) saturate(118%)
  fallback: ivory
  reduced-transparency: porcelain
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
---

# Mud Buddy Design System

Mud Buddy should feel like a real tool Dan would proudly send to neighbors: useful first, visually restrained, warm without being beige sludge, and precise enough that the app feels trustworthy with private household data.

## Product Principle

Build the actual usable app first. The first screen must make it obvious that a homeowner can upload an EBMUD usage file in the browser and get a private report. Marketing, launch copy, AI-agent instructions, test harnesses, and GitHub mechanics belong below the product or in docs.

## Visual Direction

Use Claude-like warmth in light mode, X/xAI restraint in density and contrast, and Linear-like precision in alignment. Use a calm reservoir-to-porcelain water gradient, frosted porcelain surfaces, dark ink and graphite text, and reservoir for primary actions.

The palette should feel like a friendly sibling to EBMUD's civic-water identity: utility blue, reservoir blue, aqua, mint, and warm amber. Don't use EBMUD logos, authenticated screenshots, or anything that implies official endorsement.

## Components

Use the shared liquid glass recipe for site panels and report cards. A translucent porcelain tint, bright inner edge, and soft contact and depth shadows give the cards a continuous 24 px curve. Controls use 16 px curves. Keep cards compact and use hierarchy and whitespace to group information. The display specification defines the accessibility floors and fallbacks.

Buttons should be direct, with at least 52 px touch targets. Use one solid reservoir primary action per decision area and quieter glass secondary controls. Focus states must be visible and accessible.

## Imagery

Use generated raster images as evidence of the product world: browser-local reporting, gardens, fixtures, meters, privacy boundaries, and official-resource signposts. Avoid placeholder SVG slop, fake dashboards full of unreadable text, real screenshots, EBMUD logos, account numbers, service addresses, raw usage-file rows, and authenticated portal imagery.

SVG is still appropriate for crisp diagrams, tiny icons, and report charts. Raster images should carry the emotional and editorial weight.

## Copy

Write like a capable neighbor, not a breathless startup. Prefer: "Upload your EBMUD usage file", "See what changed", "Check irrigation first", and "Use EBMUD directly for official issues." Avoid jargon like "artifact", "release gate", "agent assist", and "synthetic matrix" on the public app surface.

## Must Not Do

Don't make a landing page when the product is an app.
Don't use purple-blue gradients, glow blobs, nested card stacks, or decorative dashboards.
Don't use real private data in public screenshots or images.
Don't imply EBMUD affiliation or certified leak/billing diagnosis.
Don't add new colors, fonts, radii, or decorative motifs unless this file is updated first.
