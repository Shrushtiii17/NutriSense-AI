# NutriSense AI — Design Tokens Reference

Extracted directly from the Stitch clinical interface design source files (`/design`).

---

## 1. Color Palette

The interface uses a clinical botanical sage green aesthetic complemented by amber warnings and critical crimson alerts.

### Primary (Botanical Clinical Green)
- **`primary`**: `#096444` — Core brand green, primary buttons, active items, key highlights
- **`primary-container`**: `#2e7d5b` — Action button hover state, prominent active tags
- **`primary-fixed`**: `#a4f3ca` — Light mint badge background, active stepper bubble
- **`primary-fixed-dim`**: `#88d6af` — Soft mint border / badge tone
- **`on-primary`**: `#ffffff` — Text on primary fill
- **`on-primary-container`**: `#d0ffe3` — Text on primary container
- **`on-primary-fixed`**: `#002113` — Dark text on primary-fixed badges
- **`on-primary-fixed-variant`**: `#005236` — Deep forest green text for fixed badges
- **`inverse-primary`**: `#88d6af` — Bright mint accent for dark mode or dark overlays

### Secondary (Warm Amber Warning & Caution)
- **`secondary`**: `#8b5000` — Warm amber text / icons for moderate risks (e.g., sodium, moderate sugars)
- **`secondary-container`**: `#fda13a` — High-visibility warning badge fill
- **`secondary-fixed`**: `#ffdcbe` — Pale peach/amber badge background
- **`secondary-fixed-dim`**: `#ffb871` — Muted amber highlight
- **`on-secondary`**: `#ffffff` — White text on secondary
- **`on-secondary-container`**: `#6a3c00` — Dark brown-amber text
- **`on-secondary-fixed`**: `#2d1600` — Deep text on secondary-fixed pills

### Tertiary & Error (Critical Clinical Warnings & Breaches)
- **`tertiary`**: `#a4262b` — Dark red for severe allergen breaches, high-GI warnings
- **`tertiary-container`**: `#c63f41` — Crimson container
- **`tertiary-fixed`**: `#ffdad7` — Pale pink/rose alert card background and badge fill
- **`tertiary-fixed-dim`**: `#ffb3af` — Soft crimson border / badge tone
- **`on-tertiary`**: `#ffffff` — Text on tertiary
- **`on-tertiary-container`**: `#fff1ef` — Light text on tertiary container
- **`on-tertiary-fixed`**: `#410005` — Deep red text on pale alert chips
- **`error`**: `#ba1a1a` — Standard clinical error red
- **`error-container`**: `#ffdad6` — Light red alert container background
- **`on-error`**: `#ffffff` — Text on error
- **`on-error-container`**: `#93000a` — Deep red text on error container

### Surface & Neutral (Sage / Mint Ambient Tones)
- **`surface`**: `#e7fff2` — Base ambient tinted surface
- **`surface-dim`**: `#c8dfd3` — Darker neutral sage tone
- **`surface-bright`**: `#e7fff2` — Ambient luminous highlight
- **`surface-container-lowest`**: `#ffffff` — Pure white card & sheet backgrounds
- **`surface-container-low`**: `#e1f9ec` — Light sage tint for subtle panels & inputs
- **`surface-container`**: `#dcf3e7` — Medium sage tint for active pill tabs & chips
- **`surface-container-high`**: `#d6eee1` — Elevated sage cards & progress tracks
- **`surface-container-highest`**: `#d0e8dc` — Strongest sage container level
- **`surface-variant`**: `#d0e8dc` — Border and divider tone
- **`surface-tint`**: `#176b4b` — Colored elevation shadow tint
- **`on-surface`**: `#0b1f18` — Primary text color (almost black with faint sage undertone)
- **`on-surface-variant`**: `#3f4943` — Muted/secondary text color
- **`inverse-surface`**: `#20342c` — Dark camera viewfinder background
- **`inverse-on-surface`**: `#dff6ea` — Text on viewfinder dark surface
- **`outline`**: `#6f7a72` — Input borders and icon outlines
- **`outline-variant`**: `#bec9c1` — Subtle dividing lines and inactive step dots

---

## 2. Typography

- **Headlines & Display**: `Plus Jakarta Sans` (`600`, `700`)
- **Body & Labels**: `Inter` (`400`, `500`, `600`)

| Token | Size | Line Height | Weight | Family |
|---|---|---|---|---|
| `display-hero` | 44px | 52px | 700 (Bold) | Plus Jakarta Sans |
| `display-hero-mobile`| 32px | 40px | 700 (Bold) | Plus Jakarta Sans |
| `headline-lg` | 28px | 36px | 600 (SemiBold) | Plus Jakarta Sans |
| `headline-md` | 22px | 30px | 600 (SemiBold) | Plus Jakarta Sans |
| `headline-sm` | 18px | 26px | 600 (SemiBold) | Plus Jakarta Sans |
| `body-xl` | 20px | 30px | 400 (Regular) | Inter |
| `body-lg` | 18px | 28px | 400 (Regular) | Inter |
| `body-md` | 16px | 24px | 400 (Regular) | Inter |
| `body-sm` | 14px | 20px | 400 (Regular) | Inter |
| `label-lg` | 16px | 24px | 600 (SemiBold) | Inter |
| `label-md` | 14px | 20px | 600 (SemiBold) | Inter |
| `label-sm` | 12px | 16px | 500 (Medium) | Inter |

---

## 3. Border Radii

- **`DEFAULT`**: `0.25rem` (4px)
- **`lg`**: `0.5rem` (8px) — Inner chips, badges, compact buttons
- **`xl`**: `0.75rem` (12px) — Standard inputs, buttons, segmented pills
- **`2xl`**: `1rem` (16px) — Primary cards, modals, preview containers
- **`3xl`**: `1.5rem` (24px) — Outer app cards & viewports
- **`full`**: `9999px` — Rounded pill tags, profile pills, status indicators

---

## 4. Spacing System

- **`space-xs`**: `0.25rem` (4px)
- **`space-sm`**: `0.5rem` (8px)
- **`space-md`**: `1rem` (16px)
- **`space-lg`**: `1.5rem` (24px)
- **`space-xl`**: `2rem` (32px)
- **`gutter`**: `1.5rem` (24px) desktop container padding
- **`gutter-mobile`**: `1rem` (16px) mobile container padding
- **`margin`**: `2rem` (32px)
- **`margin-mobile`**: `1rem` (16px)

---

## 5. Shadows

- **Header / Sticky Navigation**: `0 1px 8px rgba(0, 0, 0, 0.04)`
- **Standard Card**: `0 4px 20px -2px rgba(9, 100, 68, 0.05), 0 2px 6px -1px rgba(0, 0, 0, 0.03)`
- **Primary Button**: `0 4px 14px rgba(9, 100, 68, 0.2)`
- **Bottom Dock Bar**: `0 -4px 20px rgba(0, 0, 0, 0.06)`

---

## 6. Button & Component Styles

- **Primary Button**: Botanical green (`bg-primary #096444`), white text (`text-on-primary`), rounded-xl (`rounded-xl`), height 48px–52px, shadow with hover elevation to `bg-primary-container (#2e7d5b)`.
- **Secondary Button**: Soft sage (`bg-surface-container-low`), primary text (`text-primary`), hover `bg-surface-container`.
- **Destructive / Discard Button**: Ghost neutral (`bg-surface-container` or transparent), text `text-on-surface-variant hover:text-tertiary`.
- **Segmented Switcher**: Pill container (`bg-surface-container-low p-1 rounded-xl`), active tab `bg-primary text-on-primary shadow-sm rounded-lg`.
- **Input Fields**: Height 48px–50px, background `bg-surface-container-low/50 hover:bg-surface-container-low`, focus ring `focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest`, rounded-xl.
