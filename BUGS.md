# NutriSense AI - QA Audit & Design Discrepancy Report

This document records the comprehensive audit comparing the running application against the visual source of truth (`/design/<screen>/screenshot.png` and `code.html`), build/typecheck status, and functional flow testing (`login → onboarding → scan → review → result`).

---

## 1. Visual Comparison Against `/design` (Screen by Screen)

### Screen 1: Login (`/login`)
- **Source of Truth**: `design/login/code.html` and `design/login/screenshot.png`
- **Current File**: `src/pages/LoginPage.tsx`
- **Visual Mismatches**:
  1. **Global Header Missing**: Missing the sticky top clinical navigation header (`h-20 max-w-7xl`, logo, typography, trilingual dropdown, patient pill, and profile avatar).
  2. **Background & Atmosphere Missing**: Missing the ambient background gradients and blur halos (`w-[680px] h-[360px] bg-primary-fixed/25` and `w-[420px] h-[280px] bg-surface-container-high/60`).
  3. **Top Utility Ribbon Missing**: Missing the clinical protocol status (`NDHM & GCC Health Protocol 2.4`) and the interactive Trilingual Selector capsule (`EN`, `हिंदी`, `العربية` with RTL tag).
  4. **Card Layout & Typography**: Replaced the 440px rounded-2xl auth card with an arbitrary `<Card className="max-w-lg">`. Missing the leaf icon badge (`w-13 h-13 bg-surface-container-low`), headline styling (`Plus Jakarta Sans`), and clinical subtitle.
  5. **Tab Switcher Missing**: Missing the segmented pill tab switcher (`Log in` vs `Sign up` with icons).
  6. **Form Inputs Missing**: Missing the clinical email input, password input with lock icon, password visibility toggle eye button, and dynamic password strength gauge.
  7. **Sign-up Elements Missing**: Missing the legal full name input (`For clinical matching`).
  8. **Auxiliary Actions Missing**: Missing the "Forgot password?" link, "Remember me" checkbox, HIPAA zero-knowledge badge, and Google Health OAuth alternative button.
  9. **Responsive Breakpoints**:
     - **360px**: Card padding overflows; dev banner wraps into multiple lines obscuring the top viewport.
     - **768px**: Card floats off-center without design token margins.
     - **1280px**: Max-width is wrong (512px instead of 440px auth card inside 1024px centered ribbon container).

---

### Screen 2: Onboarding (`/onboarding`)
- **Source of Truth**: `design/onboarding/code.html` and `design/onboarding/screenshot.png`
- **Current File**: `src/pages/OnboardingPage.tsx`
- **Visual Mismatches**:
  1. **Global Header & Footer Missing**: Neither the top header nor the NDHM medical disclaimer footer is rendered.
  2. **Background Ambient Halos Missing**: Three blur halos (`w-96`, `w-[420px]`, `w-80`) with primary/secondary tints are missing.
  3. **Top Utility Ribbon Missing**: Missing the "Account created successfully" verified pill and the trilingual language switcher.
  4. **Experience Header Card Missing**: Missing the large header section with clinical notes icon badge (`w-14 h-14 bg-primary-fixed`), uppercase subtitle `Onboarding Experience`, headline `Nutritional Calibration`, and `Estimated 90 seconds` live pulse pill.
  5. **Step Cards Grid Missing**: Design features a 3-card grid (`About you` with 40% progress bar, `Health conditions`, `Allergies & diet`). Implementation uses a basic horizontal `<Stepper>` inside a stub card.
  6. **Feature Split Grid Missing (12-column)**:
     - Missing the Left 7-column "What this unlocks for you" section (3 benefit rows with icons + 3 clinical tag pills: `HbA1c Conscious`, `BP-Safe Low Na+`, `Zero Hidden HFCS`).
     - Missing the Right 5-column "Clinical Privacy Shield" card with Zero-Knowledge encryption explainer and ABDM badge.
  7. **Footer Actions & Security Metadata Missing**: Missing "Skip for now, explore with default profile" link, "Set up my profile" primary button with arrow, and the bottom `AES-256 Medical Grade At-Rest Protection` strip.
  8. **Responsive Breakpoints**:
     - **360px**: Buttons stack abruptly; card padding lacks mobile tokens (`px-4`, `py-6`).
     - **768px**: Missing the responsive step cards wrapping (`md:grid-cols-3`).
     - **1280px**: Layout is confined to `max-w-4xl` stub instead of design's layered cards layout.

---

### Screen 3: Scan (`/scan`)
- **Source of Truth**: `design/scan/code.html` and `design/scan/screenshot.png`
- **Current File**: `src/pages/ScanPage.tsx`
- **Visual Mismatches**:
  1. **Global Header Missing**: Sticky top header not rendered.
  2. **Top Meta & Breadcrumb Ribbon Missing**: Missing `Telemetry Hub > Optical Label Extraction`, headline `Food Label Scanner`, and subtitle.
  3. **Active Patient Profile Pill Missing**: Missing the live pulsing indicator (`Active Profile: Sunita Sharma • Type 2 Diabetes, HTN`, `Nut Allergy Trigger` badge, and `Switch` link).
  4. **Camera Viewfinder Viewport Missing**:
     - Replaced with a static dark box with placeholder text.
     - Missing the live camera video stream / image feed backdrop.
     - Missing the 4 viewfinder bracket corners (`border-primary-fixed`).
     - Missing the animated horizontal scan line (`animate-pulse`).
     - Missing the top telemetry badges (`Autofocus Locked`, `Lighting: Optimal`, `OCR: EN • हिं • عر`).
     - Missing the detected ingredients optical read overlay with confidence percentage and high-glycemic marker pill.
     - Missing the bottom instruction pill: "Position the package ingredient table directly inside the brackets".
  5. **Camera Controls Strip Missing**: Missing the shutter button, upload image alternative, flash toggle, and zoom controls.
  6. **Right 4-Column Quick Intelligence Missing**:
     - Design contains full Metabolic Audit card with circular ScoreGauge (36%), Biomarker Guardrail progress bars, and Rapid Clinical Advice card.
     - Implementation renders a minimal mock card with no real telemetry data.
  7. **Responsive Breakpoints**:
     - **360px**: Viewfinder is squished by hardcoded `h-64`; controls clash.
     - **768px**: Right column drops below without proper `space-lg` spacing.
     - **1280px**: Does not adhere to the 8-column / 4-column desktop layout.

---

### Screen 4: Review (`/review`)
- **Source of Truth**: `design/review/code.html` and `design/review/screenshot.png`
- **Current File**: `src/pages/ReviewPage.tsx`
- **Visual Mismatches**:
  1. **Global Header & Processing Stepper Missing**: Missing the 3-stage breadcrumb stepper ribbon (`1. Capture Label (✓)` -> `2. Review & Verify OCR (Current)` -> `3. Clinical Suitability Report`).
  2. **Active Profile Indicator Pill Missing**: Missing `Sunita Sharma (T2D • HTN • Nut Allergy)`.
  3. **Stage Header & Re-run Action Missing**: Missing stage title, subtitle, and `Re-run OCR Filter` secondary action.
  4. **Left 5-Column Diagnostics Column Missing**:
     - Missing the high-resolution source package photo card with hover zoom and invert contrast buttons.
     - Missing the `Active Ingestion Zone` dashed bounding box overlay.
     - Missing the floating optical badges (`Hindi + English`, `OCR Quality: 96.4%`).
     - Missing bottom image action pills (`Crop Scan`, `Retake Photo`).
     - Missing the Metadata Spec Strip (`FSSAI Lic.`, `Tokens Verified`, `Scanned Just now`, engine version).
     - Missing the Confidence Thresholds legend card (High >90%, Medium 70-89%, Low <70%).
  5. **Right 7-Column Workstation Missing**:
     - Replaced with 4 static mock chips inside a development card.
     - Missing the filter pill tabs (`All (12)`, `High Confidence (7)`, `Flagged / Tripwires (3)`).
     - Missing interactive chip editing and deletion controls.
     - Missing the "Add Missing / Manual Ingredient" input bar.
     - Missing the Clinical Tripwire Alerts callout box.
     - Missing the primary CTA button "Confirm Ingredients & Run Clinical Audit →".
  6. **Responsive Breakpoints**:
     - **360px**: Plain chips overflow or break awkwardly without confidence colors.
     - **768px**: No side-by-side workstation layout; stacks into a narrow card.
     - **1280px**: Does not use the 12-column grid (`max-w-7xl`).

---

### Screen 5: Result (`/result`)
- **Source of Truth**: `design/result/code.html` and `design/result/screenshot.png`
- **Current File**: `src/pages/ResultPage.tsx`
- **Visual Mismatches**:
  1. **Global Header & Full Stepper Missing**: Header and clinical patient filter ribbon (`Sunita Sharma (Female, 58)`) are missing.
  2. **Left 5-Column Panel Missing**:
     - Missing product packaging preview with bounding box annotations (`REGION: INGREDIENTS_HI_EN`).
     - Missing Detected Script badge (`Devanagari & Latin`) and Lot/Timestamp badge.
     - Missing Extracted Label Text panel with raw bilingual scanned string and UTF-8 parser badge.
     - Missing Mapped Linguistic Entities badges (16 tags with severity highlights).
     - Missing Additive & Clinical Glossary accordion (INS 500ii, INS 330).
  3. **Right 7-Column Analytical Dashboard Missing**:
     - Replaced by a mock card with a single 38 score gauge and 3 text rows.
     - Missing the large Suitability Index header card with `NOT RECOMMENDED` critical badge and breach rationale.
     - Missing Clinical Biomarker Guardrails gauges/bars (Glycemic Peak Surge, Snack Sodium Budget bar, Allergen Tripwire).
     - Missing High-Impact Culprit Breakdown accordion rows (Invert Sugar Syrup, Maltodextrin, Refined Palm Oil) with expandable metabolic rationale.
     - Missing Safe Recommended Alternatives card (`Roasted Makhana`, `Roasted Chana`) with suitability match tags.
     - Missing action buttons: `Export Clinical PDF`, `Share with Doctor`, `Scan Another Food`.
  4. **Responsive Breakpoints**:
     - **360px**: Card text wraps improperly; numbers and labels lose visual hierarchy.
     - **768px**: Missing two-column proportional layout.
     - **1280px**: Constrained to `max-w-5xl` instead of full `max-w-7xl` 12-column dashboard.

---

## 2. Build, Lint & Typecheck Results

- **TypeScript (`tsc --noEmit`)**: **PASSED (0 errors)**. Strict mode enabled.
- **Production Build (`vite build`)**: **PASSED (0 errors)**. 45 modules transformed, production bundle emitted cleanly.
- **Lint**: No ESLint script configured in `package.json`.
- **Runtime Console Warnings & Deviations**:
  1. `RouteDevBanner` in `src/App.tsx` permanently injects a top debugging bar in all viewports, shifting page content down by 40px and conflicting with fixed headers.
  2. External Google image URLs from `design/*.html` (`https://lh3.googleusercontent.com/...`) fail if offline; local fallbacks or cached assets are needed for true offline operation.

---

## 3. Functional Flow Bugs (`login → onboarding → scan → review → result`)

1. **State Disconnection & Data Loss Between Steps**:
   - `ScanPage` does not capture an image or execute OCR; its CTA only performs an unparameterized `navigate('/review')`.
   - `ReviewPage` does not read OCR results or state; it displays 4 static mock chips. Any edits or additions are impossible.
   - `ResultPage` does not receive reviewed ingredients or call a scoring interface; it renders hardcoded static numbers (38% score, 420mg sodium).
2. **Profile Calibration / Editing Path Missing**:
   - Project rule dictates: *"Onboarding re-opened in edit mode is the only profile-editing path."*
   - `/onboarding` contains no form fields, inputs, or state persistence to calibrate age, chronic conditions, or allergies. There is no edit mode capability.
3. **Authentication Form Bypassed**:
   - `LoginPage` lacks form validation. Clicking "Log In as Sunita Sharma & Continue" bypasses email and password inputs entirely.
   - "Sign up" tab is non-functional, preventing new profile creation.
4. **Hardcoded Mock Data in Shipped Screens**:
   - Project rule dictates: *"No fabricated data in the shipped app: no sample labels, no fake OCR text, no hard-coded scores."*
   - `ReviewPage.tsx` and `ResultPage.tsx` currently render fabricated strings directly in JSX.
5. **Missing Unified Scoring Interface**:
   - Project rule dictates: *"Scoring lives behind one interface (assess) so a backend can replace it later."*
   - No `assess()` function or clinical evaluation engine exists; numbers are statically hardcoded in JSX.

---

## 4. Issue Classification & Ranking

| Priority | Issue Description | Affected File |
| :--- | :--- | :--- |
| **Blocker** | Entire screen UI in `src/pages/` is composed of dev placeholder cards instead of matching `/design` screens and tokens. | `src/pages/LoginPage.tsx`<br>`src/pages/OnboardingPage.tsx`<br>`src/pages/ScanPage.tsx`<br>`src/pages/ReviewPage.tsx`<br>`src/pages/ResultPage.tsx` |
| **Blocker** | No state flow between screens: Scan does not pass OCR tokens to Review, Review does not pass edited items to Result, Result does not run clinical evaluation. | `src/pages/ScanPage.tsx`<br>`src/pages/ReviewPage.tsx`<br>`src/pages/ResultPage.tsx` |
| **Blocker** | Onboarding lacks interactive profile calibration and edit mode (the only permitted profile editing path). | `src/pages/OnboardingPage.tsx` |
| **Major** | Fabricated sample ingredients and hardcoded scores in shipped UI, violating project rules. | `src/pages/ReviewPage.tsx`<br>`src/pages/ResultPage.tsx` |
| **Major** | Scoring engine not abstracted behind single `assess()` interface. | `src/pages/ResultPage.tsx`<br>`src/data/mockData.ts` |
| **Major** | Login page lacks real form inputs, credential validation, and Sign-up mode. | `src/pages/LoginPage.tsx` |
| **Major** | Global fixed Header and persistent footer components are missing across all screens. | `src/App.tsx`<br>`src/components/Header.tsx` |
| **Minor** | `RouteDevBanner` hardcoded in `App.tsx` clashing with page headers in production. | `src/App.tsx` |
| **Minor** | No offline fallback placeholders for external Google usercontent imagery. | `design/*/code.html` |

