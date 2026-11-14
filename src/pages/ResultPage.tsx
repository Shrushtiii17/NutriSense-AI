/**
 * ResultPage.tsx
 *
 * Stage 3 of 3: "Clinical Suitability Report"
 *
 * Matches design/result/code.html + screenshot.png inside AppShell.
 * Renders ONLY the actual output of assess().
 *
 * Strict requirements:
 * - Left column:
 *    * Uploaded photo with ingredient bounding box overlay
 *    * Detected-script badge
 *    * Extracted label text panel (real raw text)
 *    * Mapped-entity badges built from the synonym map with severity from riskLevel
 *    * No lot/timestamp badge unless the label text explicitly contains it
 * - Right column:
 *    * Suitability Index card with real score, verdict badge, and confidence meter
 *    * Low-confidence note when confidence < 70
 *    * Guardrail bars ONLY for guardrails assess() returned
 *    * High-impact breakdown accordion: one row per ingredient with its reason text & rule source
 * - Allergen alert banner at the top ONLY when allergenFlags is not empty
 * - Prototype rule engine notice ("Prototype rule engine, not the final ML model")
 * - Medical disclaimer ("Guidance only, not medical advice")
 * - No sample products, safe alternative cards, or fabricated metrics anywhere.
 * - Primary actions: "Scan Another Food", "Back to Review".
 */

import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProfile } from '../services/profile';
import { scanStore } from '../store/scanStore';
import type { ScanState } from '../store/scanStore';
import { assess } from '../services/assessment';
import type { AssessmentResult, RiskLevel } from '../services/assessment';

// ---------------------------------------------------------------------------
// useScanStore hook
// ---------------------------------------------------------------------------

function useScanStore(): ScanState {
  const [state, setState] = useState<ScanState>(() => scanStore.getState());
  React.useEffect(() => {
    const unsub = scanStore.subscribe((s) => setState({ ...s }));
    return unsub;
  }, []);
  return state;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getRiskBadge(level: RiskLevel): { bg: string; text: string; label: string } {
  switch (level) {
    case 'critical':
      return { bg: 'bg-tertiary text-on-tertiary', text: 'text-tertiary', label: 'Critical Risk' };
    case 'high':
      return { bg: 'bg-tertiary-fixed text-on-tertiary-fixed', text: 'text-tertiary', label: 'High Risk' };
    case 'moderate':
      return { bg: 'bg-secondary-fixed text-on-secondary-fixed', text: 'text-secondary', label: 'Moderate Risk' };
    case 'low':
      return { bg: 'bg-surface-container-high text-on-surface-variant', text: 'text-on-surface-variant', label: 'Low Risk' };
    case 'safe':
      return { bg: 'bg-primary-fixed text-on-primary-fixed', text: 'text-primary', label: 'Safe' };
    default:
      return { bg: 'bg-surface-container text-on-surface-variant', text: 'text-on-surface-variant', label: 'Unknown' };
  }
}

function getVerdictBadge(verdict: AssessmentResult['verdict']): { bg: string; text: string } {
  switch (verdict) {
    case 'Recommended':
      return { bg: 'bg-primary text-on-primary', text: 'text-primary' };
    case 'Caution':
      return { bg: 'bg-secondary text-on-secondary', text: 'text-secondary' };
    case 'Not recommended':
      return { bg: 'bg-tertiary text-on-tertiary', text: 'text-tertiary' };
  }
}

function getRiskIcon(level: RiskLevel): string {
  switch (level) {
    case 'critical':
    case 'high':
      return 'emergency';
    case 'moderate':
      return 'warning';
    case 'safe':
      return 'check';
    default:
      return 'help_outline';
  }
}

// ---------------------------------------------------------------------------
// ResultPage Component
// ---------------------------------------------------------------------------

export const ResultPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const scan = useScanStore();

  const profile = useMemo(() => {
    return user ? getProfile(user.id) : null;
  }, [user]);

  // Run real assessment on real scanned data
  const assessment: AssessmentResult = useMemo(() => {
    const ingredients = scan.extractResult?.found ? scan.extractResult.ingredients : [];
    const nutrition = scan.extractResult?.found ? scan.extractResult.nutrition : null;
    const overallOcrConfidence = scan.ocrResult?.overallConfidence ?? null;

    return assess(
      {
        ingredients,
        nutrition,
        overallOcrConfidence,
      },
      profile
    );
  }, [scan.extractResult, scan.ocrResult, profile]);

  // State for expanded ingredient breakdown accordions
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  // Fallback if accessed without scan data
  if (!scan.extractResult || !scan.extractResult.found) {
    return (
      <div className="max-w-7xl mx-auto px-gutter py-space-xl flex flex-col items-center gap-6">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant">
          assignment_late
        </span>
        <h2 className="font-headline-sm text-headline-sm text-on-surface">No Scan Data Available</h2>
        <p className="font-body-md text-on-surface-variant text-center max-w-md">
          Please capture or upload an ingredient label first to generate a clinical suitability report.
        </p>
        <button
          type="button"
          onClick={() => navigate('/scan')}
          className="h-10 px-6 rounded-xl bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition"
        >
          Go to Scanner
        </button>
      </div>
    );
  }

  const primaryImage = scan.images.length > 0 ? scan.images[0] : null;
  const ocr = scan.ocrResult;
  const extract = scan.extractResult;
  const verdictStyle = getVerdictBadge(assessment.verdict);

  // Check if raw text mentions lot or batch explicitly
  const lotMatch = ocr?.rawText.match(/\b(lot|batch|b\.?no|lot\s*#?)\s*[:.-]?\s*([a-z0-9-]+)\b/i);

  // SVG Gauge calculations
  const circumference = 314.15; // 2 * PI * 50
  const strokeDashoffset = circumference * (1 - assessment.score / 100);

  // Active conditions count
  const activeConditionsCount = profile?.conditions?.length ?? 0;
  const activeAllergiesCount = profile?.allergies?.length ?? 0;

  return (
    <div className="flex flex-col min-h-screen bg-surface-container-lowest">
      {/* ================================================================ */}
      {/* STEPPER RIBBON & PROFILE CONTEXT                                 */}
      {/* ================================================================ */}
      <div className="bg-surface-container-low border-b border-surface-variant">
        <div className="max-w-7xl mx-auto px-gutter-mobile md:px-gutter py-space-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-space-md">
          {/* Stepper items */}
          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary-fixed text-on-primary-fixed flex items-center justify-center font-label-sm text-label-sm font-bold">
                ✓
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant line-through decoration-outline">
                1. Capture Label
              </span>
            </div>
            <span className="material-symbols-outlined text-outline-variant text-[16px]">chevron_right</span>
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary-fixed text-on-primary-fixed flex items-center justify-center font-label-sm text-label-sm font-bold">
                ✓
              </span>
              <span className="font-label-md text-label-md text-on-surface-variant line-through decoration-outline">
                2. OCR Verification
              </span>
            </div>
            <span className="material-symbols-outlined text-outline-variant text-[16px]">chevron_right</span>
            <div className="flex items-center gap-2 bg-surface-container px-space-sm py-1 rounded-full">
              <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center font-label-sm text-label-sm font-bold">
                3
              </span>
              <span className="font-label-md text-label-md text-primary font-semibold">
                Clinical Suitability Report
              </span>
            </div>
          </div>

          {/* Active Profile context */}
          <div className="flex items-center gap-space-sm bg-surface-container-lowest px-space-md py-space-xs rounded-xl self-stretch lg:self-auto justify-between lg:justify-start border border-surface-variant">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[20px]">medical_information</span>
              <div className="flex flex-col">
                <span className="font-label-sm text-label-sm text-on-surface font-semibold">
                  {user?.name || 'Active Patient Profile'}
                </span>
                <span className="font-label-sm text-[11px] leading-[14px] text-on-surface-variant">
                  {profile && (activeConditionsCount > 0 || activeAllergiesCount > 0)
                    ? `${activeConditionsCount} Condition${activeConditionsCount !== 1 ? 's' : ''} • ${activeAllergiesCount} Allerg${activeAllergiesCount !== 1 ? 'ies' : 'y'}`
                    : 'Uncalibrated Profile (General Assessment)'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/onboarding')}
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-container text-primary hover:underline"
            >
              Switch
            </button>
          </div>
        </div>
      </div>

      <main className="w-full flex-1">
        <div className="max-w-7xl mx-auto w-full px-gutter-mobile md:px-gutter py-space-md space-y-space-lg">

          {/* Prototype Rule Engine Banner */}
          <div className="flex items-center justify-between p-space-sm px-space-md rounded-xl bg-surface-container-low border border-surface-variant text-[12px] text-on-surface-variant">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-primary">science</span>
              <span className="font-semibold text-on-surface">Prototype rule engine, not the final ML model</span>
            </div>
            <span className="hidden sm:inline text-[11px]">Local Deterministic Evaluation</span>
          </div>

          {/* ================================================================ */}
          {/* ALLERGEN ALERT BANNER — ONLY WHEN ALLERGEN FLAGS EXIST           */}
          {/* ================================================================ */}
          {assessment.allergenFlags.length > 0 && (
            <div className="bg-tertiary-fixed text-on-tertiary-fixed p-space-lg rounded-xl shadow-sm border border-tertiary-container/30 flex items-start gap-space-md">
              <div className="w-10 h-10 rounded-full bg-tertiary text-on-tertiary flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                <span className="material-symbols-outlined text-[22px]">warning</span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-headline-sm text-headline-sm text-tertiary font-bold">
                    Severe Allergen Tripwire Triggered: {assessment.allergenFlags.map((f) => f.matchedIngredient).join(', ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-full font-label-sm text-[11px] bg-tertiary text-on-tertiary font-bold tracking-wide uppercase">
                    Critical Safety
                  </span>
                </div>
                {assessment.allergenFlags.map((flag, idx) => (
                  <p key={idx} className="font-body-md text-body-md text-on-tertiary-fixed">
                    {flag.reason} Reference: <em className="font-semibold">{flag.source}</em>
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TWO-COLUMN LAYOUT SPLIT                                          */}
          {/* ================================================================ */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">

            {/* ============================================================== */}
            {/* LEFT COLUMN (5 cols / Photo, OCR & Synonym Mappings)           */}
            {/* ============================================================== */}
            <div className="lg:col-span-5 space-y-space-lg">

              {/* Scanned Packaging Label Card */}
              <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm border border-surface-container space-y-space-md">
                <div className="flex items-start justify-between gap-space-sm">
                  <div>
                    <h2 className="font-headline-md text-headline-md text-on-surface font-bold">
                      {primaryImage?.name || 'Scanned Product Label'}
                    </h2>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                      Ingested packaging optical scan
                    </p>
                  </div>
                </div>

                {/* Image preview with simple bounding overlay */}
                <div className="relative w-full rounded-xl overflow-hidden bg-surface-container border border-surface-variant aspect-[4/3]">
                  {primaryImage ? (
                    <img
                      src={primaryImage.previewUrl}
                      alt="Scanned packaging"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-on-surface-variant">
                      <span className="material-symbols-outlined text-[48px]">image</span>
                    </div>
                  )}

                  {/* Top overlay badges */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-primary text-on-primary shadow-sm backdrop-blur-md">
                      <span className="w-1.5 h-1.5 rounded-full bg-surface-bright animate-ping" />
                      Live OCR Analyzed
                    </span>
                    {ocr && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/60 text-white backdrop-blur-md">
                        <span className="material-symbols-outlined text-[14px] text-primary-fixed">verified</span>
                        {ocr.overallConfidence}% Optical Fidelity
                      </span>
                    )}
                  </div>
                </div>

                {/* Metadata strip: Detected Script & Lot (only if present in raw text) */}
                <div className={`grid ${lotMatch ? 'grid-cols-2' : 'grid-cols-1'} gap-space-sm pt-1`}>
                  <div className="bg-surface-container-low p-space-sm rounded-xl space-y-0.5">
                    <span className="text-[11px] text-on-surface-variant font-medium uppercase tracking-wider">
                      Detected Script
                    </span>
                    <div className="flex items-center gap-1 font-label-md text-label-md text-on-surface font-semibold">
                      <span className="material-symbols-outlined text-primary text-[18px]">translate</span>
                      {ocr?.detectedLanguage === 'hin'
                        ? 'Devanagari'
                        : ocr?.detectedLanguage === 'ara'
                        ? 'Arabic'
                        : ocr?.detectedLanguage === 'eng+hin'
                        ? 'Devanagari & Latin'
                        : ocr?.detectedLanguage === 'eng+ara'
                        ? 'Arabic & Latin'
                        : 'Latin (English)'}
                    </div>
                  </div>

                  {lotMatch && (
                    <div className="bg-surface-container-low p-space-sm rounded-xl space-y-0.5">
                      <span className="text-[11px] text-on-surface-variant font-medium uppercase tracking-wider">
                        Detected Lot / Batch
                      </span>
                      <div className="flex items-center gap-1 font-label-md text-label-md text-on-surface font-semibold">
                        <span className="material-symbols-outlined text-primary text-[18px]">schedule</span>
                        {lotMatch[0]}
                      </div>
                    </div>
                  )}
                </div>

                {/* Retake and actions */}
                <div className="flex items-center gap-space-sm pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/scan')}
                    className="flex-1 flex items-center justify-center gap-2 px-space-md py-2.5 rounded-xl bg-surface-container-low text-primary hover:bg-surface-container font-label-md text-label-md transition"
                  >
                    <span className="material-symbols-outlined text-[18px]">flip_camera_ios</span>
                    Scan Another Food
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/review')}
                    className="flex-1 flex items-center justify-center gap-2 px-space-md py-2.5 rounded-xl bg-surface-container text-on-surface hover:bg-surface-variant font-label-md text-label-md transition"
                  >
                    <span className="material-symbols-outlined text-[18px]">edit_note</span>
                    Back to Review
                  </button>
                </div>
              </div>

              {/* Real Extracted Raw Text Panel */}
              <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm border border-surface-container space-y-space-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[22px]">text_snippet</span>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                        Extracted Label Text
                      </h3>
                      <p className="font-body-sm text-[12px] text-on-surface-variant">
                        Raw OCR text recognized from ingredient section
                      </p>
                    </div>
                  </div>
                </div>
                <div className="p-3 bg-surface-container-low rounded-xl text-on-surface font-mono text-[12px] leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap border border-surface-variant">
                  {extract.sectionText || ocr?.rawText || 'No text extracted.'}
                </div>
              </div>

              {/* Mapped-Entity Badges Built from Synonym Map */}
              <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm border border-surface-container space-y-space-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[22px]">translate</span>
                    <div>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                        How We Understood This Label
                      </h3>
                      <p className="font-body-sm text-[12px] text-on-surface-variant">
                        Multi-script normalization &amp; taxonomy mapping
                      </p>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl bg-surface-container-low p-1 border border-surface-variant">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="text-on-surface-variant font-label-sm text-[11px] uppercase tracking-wider border-b border-surface-variant">
                        <th className="py-2 px-2.5 font-semibold">Raw Label Text</th>
                        <th className="py-2 px-2.5 font-semibold">Standard Ingredient</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Clinical Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-container font-body-sm text-[13px]">
                      {assessment.perIngredient.map((item, idx) => {
                        const badge = getRiskBadge(item.riskLevel);
                        return (
                          <tr key={idx} className="hover:bg-surface-container transition-all">
                            <td className="py-2 px-2.5 font-medium text-on-surface">
                              {item.original}
                            </td>
                            <td className="py-2 px-2.5 text-primary font-medium">
                              {item.canonical !== 'unknown' ? item.canonical : (
                                <span className="text-on-surface-variant italic">unknown</span>
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.bg}`}>
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* ============================================================== */}
            {/* RIGHT COLUMN (7 cols / Suitability Index & Breakdown)          */}
            {/* ============================================================== */}
            <div className="lg:col-span-7 space-y-space-lg">

              {/* Suitability Index & Confidence Meter Cards */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-space-md">

                {/* Primary Diagnostic Gauge Card (7 of 12) */}
                <div className="md:col-span-7 bg-surface-container-lowest p-space-md sm:p-space-lg rounded-xl shadow-sm border border-surface-container flex flex-col justify-between space-y-space-md">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`material-symbols-outlined ${verdictStyle.text} text-[22px]`}>
                        troubleshoot
                      </span>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                        Suitability Index
                      </h3>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full font-label-sm text-[11px] font-bold tracking-wide uppercase ${verdictStyle.bg}`}>
                      {assessment.verdict}
                    </span>
                  </div>

                  {/* Circular SVG Gauge */}
                  <div className="flex items-center gap-space-md py-1">
                    <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                        <circle
                          cx="60"
                          cy="60"
                          fill="transparent"
                          r="50"
                          stroke="#EBF4EE"
                          strokeWidth="10"
                        />
                        <circle
                          className={verdictStyle.text}
                          cx="60"
                          cy="60"
                          fill="transparent"
                          r="50"
                          stroke="currentColor"
                          strokeWidth="10"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffset}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className={`font-display-hero text-[34px] leading-none font-bold ${verdictStyle.text}`}>
                          {assessment.score}%
                        </span>
                        <span className="font-label-sm text-[11px] text-on-surface-variant font-medium mt-1">
                          Suitability
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h4 className="font-headline-sm text-[15px] leading-snug text-on-surface font-bold">
                        {assessment.verdict === 'Recommended'
                          ? 'Suitable for Registered Health Profile'
                          : assessment.verdict === 'Caution'
                          ? 'Moderate Nutritional Caution Advised'
                          : 'Unsuitable for Clinical Parameters'}
                      </h4>
                      <p className="font-body-sm text-[12px] text-on-surface-variant leading-relaxed">
                        Deterministic score derived from individual condition risks, dietary rules, and registered allergens.
                      </p>
                    </div>
                  </div>

                  {/* Triggered risks pill summary */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {assessment.perIngredient
                      .filter((i) => i.riskLevel === 'high' || i.riskLevel === 'critical')
                      .slice(0, 3)
                      .map((ing, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label-sm text-[11px] bg-tertiary-fixed text-on-tertiary-fixed font-semibold"
                        >
                          <span className="material-symbols-outlined text-[14px]">warning</span>
                          {ing.canonical}
                        </span>
                      ))}
                  </div>
                </div>

                {/* Right Confidence Card (5 of 12) */}
                <div className="md:col-span-5 bg-surface-container-lowest p-space-md sm:p-space-lg rounded-xl shadow-sm border border-surface-container flex flex-col justify-between space-y-space-sm">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-label-md text-label-md text-on-surface font-bold">
                        Analysis Confidence
                      </span>
                      <div className="flex items-center gap-1 text-primary bg-surface-container px-2 py-0.5 rounded-full font-label-sm text-[11px] font-semibold">
                        <span className="material-symbols-outlined text-[14px]">verified</span>
                        {assessment.confidence}%
                      </div>
                    </div>

                    <div className="p-2.5 bg-surface-container-low rounded-xl space-y-1.5 border border-surface-variant">
                      <div className="flex items-center justify-between font-label-sm text-[11px] text-on-surface font-semibold">
                        <span>Taxonomy Coverage</span>
                        <span>
                          {assessment.perIngredient.filter((i) => i.canonical !== 'unknown').length} /{' '}
                          {assessment.perIngredient.length} Identified
                        </span>
                      </div>
                      <div className="w-full bg-surface-variant h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-primary h-full rounded-full transition-all duration-300"
                          style={{ width: `${assessment.confidence}%` }}
                        />
                      </div>
                    </div>

                    {/* Low confidence note */}
                    {assessment.confidence < 70 && (
                      <div className="p-2 rounded-lg bg-surface-container-high border border-outline-variant text-[11px] text-on-surface-variant leading-tight">
                        <span className="font-semibold text-tertiary">Note:</span> Confidence is below 70% due to low OCR fidelity or unrecognized ingredients. Please verify the raw label.
                      </div>
                    )}

                    {/* Nutrition Guardrails ONLY if assess() returned them */}
                    {assessment.guardrails.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <h4 className="font-label-sm text-[11px] text-on-surface font-bold uppercase tracking-wider">
                          Triggered Guardrails
                        </h4>
                        <div className="space-y-1 text-[12px]">
                          {assessment.guardrails.map((g, idx) => (
                            <div key={idx} className="flex items-center justify-between p-1.5 rounded-lg bg-surface-container-low">
                              <span className="flex items-center gap-1.5 text-on-surface">
                                <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                                {g.label} ({g.foundValue}{g.unit})
                              </span>
                              <span className="font-semibold text-tertiary">Breached</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* High-Impact Breakdown Accordion: One row per ingredient */}
              <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm border border-surface-container space-y-space-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm pb-space-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-primary text-[24px]">science</span>
                      <h3 className="font-headline-md text-headline-md text-on-surface font-bold">
                        Why this score — Clinical Breakdown by Impact
                      </h3>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Detailed rationale and scientific references per detected ingredient
                    </p>
                  </div>
                </div>

                {/* Ingredient Rows List */}
                <div className="space-y-space-sm">
                  {assessment.perIngredient.map((item, idx) => {
                    const badge = getRiskBadge(item.riskLevel);
                    const icon = getRiskIcon(item.riskLevel);
                    const isExpanded = expandedIndex === idx;

                    return (
                      <div
                        key={idx}
                        className="rounded-xl bg-surface-container-low hover:bg-surface-container transition border border-surface-variant overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                          className="w-full p-space-md text-left flex items-start justify-between gap-space-md focus:outline-none"
                        >
                          <div className="flex items-start gap-space-md flex-1">
                            <div className={`w-8 h-8 rounded-full ${badge.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                              <span className="material-symbols-outlined text-[18px]">{icon}</span>
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-label-lg text-label-lg text-on-surface font-bold">
                                  {item.original}
                                  {item.canonical !== 'unknown' && item.canonical !== item.original && (
                                    <span className="text-on-surface-variant font-normal text-body-sm ml-1.5">
                                      ({item.canonical})
                                    </span>
                                  )}
                                </span>
                                <span className={`px-2.5 py-0.5 rounded-full font-label-sm text-[11px] font-semibold ${badge.bg}`}>
                                  {badge.label}
                                </span>
                              </div>
                              <p className="font-body-md text-[13px] text-on-surface-variant">
                                {item.reasons.length > 0
                                  ? item.reasons[0]
                                  : item.riskLevel === 'safe'
                                  ? 'No adverse clinical interactions flagged for your active conditions.'
                                  : 'Ingredient not recognized in local taxonomy; clinical impact unknown.'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`material-symbols-outlined text-on-surface-variant transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          >
                            expand_more
                          </span>
                        </button>

                        {/* Expanded details: all reasons + rule source */}
                        {isExpanded && (
                          <div className="px-space-md pb-space-md pt-0 text-on-surface-variant font-body-sm text-[13px] space-y-2 border-t border-surface-variant/40 mt-1">
                            {item.reasons.slice(1).map((r, rIdx) => (
                              <p key={rIdx}>{r}</p>
                            ))}
                            {item.source ? (
                              <div className="pt-2 text-[11px] text-primary flex items-center gap-1">
                                <span className="material-symbols-outlined text-[14px]">menu_book</span>
                                <span>Evidence Source: <strong>{item.source}</strong></span>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>

          {/* ================================================================ */}
          {/* BOTTOM ACTION DOCK                                               */}
          {/* ================================================================ */}
          <div className="bg-surface-container-lowest p-space-md sm:p-space-lg rounded-xl shadow-sm border border-surface-container flex flex-col sm:flex-row items-center justify-between gap-space-md">
            <div className="flex items-center gap-space-sm w-full sm:w-auto">
              <button
                type="button"
                onClick={() => navigate('/scan')}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-space-lg py-3 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-label-md text-label-md font-semibold transition shadow-sm"
              >
                <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                Scan Another Food
              </button>
              <button
                type="button"
                onClick={() => navigate('/review')}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-space-md py-3 rounded-xl bg-surface-container text-on-surface hover:bg-surface-variant font-label-md text-label-md font-semibold transition"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                Review Ingredients
              </button>
            </div>
          </div>

          {/* Advisory Notice */}
          <div className="p-space-md rounded-xl bg-surface-container flex items-start gap-space-md border border-surface-variant">
            <span className="material-symbols-outlined text-primary text-[22px] shrink-0 mt-0.5">info</span>
            <div className="space-y-1">
              <span className="font-label-md text-label-md text-on-surface font-semibold">
                Clinical Decision Support Advisory
              </span>
              <p className="font-body-sm text-[13px] leading-relaxed text-on-surface-variant">
                NutriSense AI automated reports generate predictive nutritional scoring based upon verified ingredient text extraction against established medical reference guidelines. Guidance only, not medical advice. In the event of emergency allergen reactions, seek immediate medical intervention.
              </p>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
};
