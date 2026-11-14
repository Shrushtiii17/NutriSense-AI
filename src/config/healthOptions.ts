export interface HealthConditionOption {
  id: string;
  label: string;
  subLabel?: string;
  tagPill?: string;
}

export interface AllergyOption {
  id: string;
  label: string;
  subLabel?: string;
}

export interface DietOption {
  id: string;
  label: string;
  subLabel?: string;
}

export const GENDER_OPTIONS = [
  'Female',
  'Male',
  'Other / Prefer not to say',
] as const;

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी (Hindi)' },
  { code: 'ar', label: 'العربية (Arabic)' },
] as const;

export const HEALTH_CONDITIONS: HealthConditionOption[] = [
  {
    id: 't2d',
    label: 'Type 2 Diabetes',
    subLabel: 'High glycemic index & sugar alerts',
    tagPill: 'HbA1c Conscious',
  },
  {
    id: 'prediabetes',
    label: 'Prediabetes / Insulin Resistance',
    subLabel: 'Acute glucose surge monitoring',
    tagPill: 'Zero Hidden HFCS',
  },
  {
    id: 'htn',
    label: 'Hypertension (High BP)',
    subLabel: 'Sodium & electrolyte guardrails',
    tagPill: 'BP-Safe Low Na+',
  },
  {
    id: 'ckd',
    label: 'Renal / Kidney Care',
    subLabel: 'Sodium, potassium & phosphorus limits',
    tagPill: 'Kidney Guarded',
  },
  {
    id: 'cholesterol',
    label: 'High Cholesterol (Dyslipidemia)',
    subLabel: 'Palmolein & saturated fat tripwire',
    tagPill: 'Low Saturated Fat',
  },
  {
    id: 'fatty_liver',
    label: 'Fatty Liver (NAFLD)',
    subLabel: 'Fructose syrup & hydrogenated fat alerts',
    tagPill: 'Hepatic-Safe',
  },
  {
    id: 'celiac',
    label: 'Celiac Disease',
    subLabel: 'Zero-gluten tolerance requirement',
    tagPill: '100% Gluten-Free',
  },
  {
    id: 'thyroid',
    label: 'Thyroid Health',
    subLabel: 'Iodine balance & additive checks',
    tagPill: 'Thyroid Friendly',
  },
  {
    id: 'gerd',
    label: 'Acid Reflux / GERD',
    subLabel: 'Citric acid & spicy additive tripwire',
    tagPill: 'Low Acidity',
  },
];

export const ALLERGY_OPTIONS: AllergyOption[] = [
  { id: 'peanuts', label: 'Peanuts', subLabel: 'Zero tolerance trigger' },
  { id: 'tree_nuts', label: 'Tree Nuts (Cashew, Almond, Walnut)', subLabel: 'Anaphylaxis alert' },
  { id: 'dairy', label: 'Milk / Dairy (Lactose)', subLabel: 'Whey, casein, lactose' },
  { id: 'gluten', label: 'Gluten / Wheat', subLabel: 'Wheat flour, barley, malt' },
  { id: 'soy', label: 'Soybeans & Soy Lecithin', subLabel: 'Soy flour, emulsifiers' },
  { id: 'shellfish', label: 'Shellfish & Crustaceans', subLabel: 'Prawn, crab, shrimp extracts' },
  { id: 'fish', label: 'Fish', subLabel: 'Fish oil, gelatin' },
  { id: 'eggs', label: 'Eggs & Albumin', subLabel: 'Egg powder, emulsifiers' },
  { id: 'sesame', label: 'Sesame Seeds', subLabel: 'Sesame oil, tahini' },
  { id: 'sulphites', label: 'Sulphites (INS 220-228)', subLabel: 'Preservative tripwire' },
];

export const DIETARY_RESTRICTIONS: DietOption[] = [
  { id: 'pure_veg', label: 'Vegetarian (Pure Veg)', subLabel: 'No meat, poultry, or animal gelatin' },
  { id: 'vegan', label: 'Vegan', subLabel: '100% plant-based, no dairy or honey' },
  { id: 'halal', label: 'Halal', subLabel: 'Complies with Islamic dietary bounds' },
  { id: 'jain', label: 'Jain Diet', subLabel: 'No root vegetables, strictly non-fermented' },
  { id: 'low_sodium', label: 'Low Sodium (<320mg/serving)', subLabel: 'Cardio-renal dietary bound' },
  { id: 'low_sugar', label: 'Sugar-Free / Low Glycemic', subLabel: 'Zero added sugar or invert syrup' },
];

