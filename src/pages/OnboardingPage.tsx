import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  HEALTH_CONDITIONS,
  ALLERGY_OPTIONS,
  DIETARY_RESTRICTIONS,
  GENDER_OPTIONS,
} from '../config/healthOptions';
import {
  getProfile,
  saveProfile,
  saveEmptyProfile,
  type ClinicalProfile,
} from '../services/profile';
import { Chip } from '../components/Chip';

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = searchParams.get('mode') === 'edit';

  const { user, refreshUser } = useAuth();
  const { language, setLanguage } = useLanguage();

  const [currentStep, setCurrentStep] = useState<number>(1);

  // Form State
  const [age, setAge] = useState<string>('');
  const [gender, setGender] = useState<string>('');
  const [selectedConditions, setSelectedConditions] = useState<string[]>([]);
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>([]);
  const [selectedDiet, setSelectedDiet] = useState<string[]>([]);
  const [consentChecked, setConsentChecked] = useState<boolean>(false);
  const [consentError, setConsentError] = useState<boolean>(false);

  // Prefill existing profile if present
  useEffect(() => {
    if (!user) return;
    const existing = getProfile(user.id);
    if (existing) {
      if (typeof existing.age === 'number') setAge(String(existing.age));
      if (existing.gender) setGender(existing.gender);
      if (existing.conditions) setSelectedConditions(existing.conditions);
      if (existing.allergies) setSelectedAllergies(existing.allergies);
      if (existing.dietaryRestrictions) setSelectedDiet(existing.dietaryRestrictions);
      if (existing.consentGiven) setConsentChecked(true);
    }
  }, [user]);

  // Dynamic progress calculations per step
  const step1Progress = useMemo(() => {
    let completedFields = 0;
    if (age.trim() && !isNaN(Number(age))) completedFields++;
    if (gender) completedFields++;
    if (language) completedFields++;
    return Math.round((completedFields / 3) * 100);
  }, [age, gender, language]);

  const step2Progress = useMemo(() => {
    if (selectedConditions.length > 0) return 100;
    return currentStep > 2 ? 100 : currentStep === 2 ? 30 : 0;
  }, [selectedConditions, currentStep]);

  const step3Progress = useMemo(() => {
    if (selectedAllergies.length > 0 || selectedDiet.length > 0) return 100;
    return currentStep === 3 ? 30 : 0;
  }, [selectedAllergies, selectedDiet, currentStep]);

  // Generate dynamic clinical tag pills from selected conditions only
  const activeConditionTags = useMemo(() => {
    return selectedConditions
      .map((id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.tagPill)
      .filter((tag): tag is string => Boolean(tag));
  }, [selectedConditions]);

  const toggleCondition = (id: string) => {
    setSelectedConditions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAllergy = (id: string) => {
    setSelectedAllergies((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleDiet = (id: string) => {
    setSelectedDiet((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveProfile = () => {
    if (!consentChecked) {
      setConsentError(true);
      setCurrentStep(3); // ensure user is viewing the consent step
      return;
    }

    if (!user) return;

    const parsedAge = age.trim() ? Number(age) : undefined;
    const conditionLabels = selectedConditions.map(
      (id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label ?? id
    );
    const allergyLabels = selectedAllergies.map(
      (id) => ALLERGY_OPTIONS.find((a) => a.id === id)?.label ?? id
    );
    const dietLabels = selectedDiet.map(
      (id) => DIETARY_RESTRICTIONS.find((d) => d.id === id)?.label ?? id
    );

    const updatedProfile: ClinicalProfile = {
      userId: user.id,
      name: user.name,
      age: isNaN(parsedAge as number) ? undefined : parsedAge,
      gender: gender || undefined,
      preferredLanguage: language,
      conditions: conditionLabels,
      allergies: allergyLabels,
      dietaryRestrictions: dietLabels,
      isSkipped: false,
      consentGiven: true,
      updatedAt: new Date().toISOString(),
    };

    saveProfile(updatedProfile);
    refreshUser();
    navigate('/scan');
  };

  const handleSkipForNow = () => {
    if (user) {
      saveEmptyProfile(user.id, user.name);
      refreshUser();
    }
    navigate('/scan');
  };

  return (
    <div className="relative w-full overflow-hidden py-space-xl px-gutter flex items-center justify-center">
      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col gap-space-lg">
        {/* Top Utility Ribbon */}
        <div className="flex items-center justify-between gap-space-md">
          <div className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container shadow-sm border border-surface-variant/40">
            <span className="material-symbols-outlined text-primary text-[18px]">
              verified
            </span>
            <span className="font-label-sm text-label-sm text-primary font-semibold">
              {isEditMode ? 'Editing Calibrated Profile' : 'Account ready for calibration'}
            </span>
          </div>

          {/* Trilingual Selector */}
          <div className="flex items-center gap-space-xs bg-surface-container-low px-space-md py-space-xs rounded-full shadow-sm text-on-surface-variant font-label-sm text-label-sm border border-surface-variant/30">
            <span className="material-symbols-outlined text-primary text-[16px]">
              translate
            </span>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`transition-colors cursor-pointer ${
                language === 'en' ? 'font-bold text-primary' : 'hover:text-primary'
              }`}
            >
              EN
            </button>
            <span className="text-outline-variant">·</span>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`transition-colors cursor-pointer ${
                language === 'hi' ? 'font-bold text-primary' : 'hover:text-primary'
              }`}
            >
              हिंदी
            </button>
            <span className="text-outline-variant">·</span>
            <button
              type="button"
              onClick={() => setLanguage('ar')}
              className={`transition-colors cursor-pointer ${
                language === 'ar' ? 'font-bold text-primary' : 'hover:text-primary'
              }`}
              dir="rtl"
            >
              العربية
            </button>
          </div>
        </div>

        {/* Central Calibration Card Shell */}
        <div className="bg-surface-container-lowest rounded-xl shadow-xl overflow-hidden border border-surface-variant/30">
          <div className="p-space-lg sm:p-space-xl flex flex-col gap-space-lg">
            {/* Header Badge & Title */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
              <div className="flex items-center gap-space-md">
                <div className="w-14 h-14 rounded-xl bg-primary-fixed flex items-center justify-center text-primary shadow-sm shrink-0">
                  <span className="material-symbols-outlined text-[32px]">
                    clinical_notes
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-secondary uppercase tracking-wider font-bold">
                    {isEditMode ? 'Profile Settings' : 'Onboarding Experience'}
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface">
                    Nutritional Calibration
                  </span>
                </div>
              </div>

              {/* Real Step Status Badge */}
              <div className="inline-flex items-center gap-space-xs px-space-md py-space-xs bg-surface-container-high rounded-full self-start sm:self-auto border border-primary/20">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <span className="font-label-sm text-label-sm text-on-primary-fixed-variant font-semibold">
                  Step {currentStep} of 3
                </span>
              </div>
            </div>

            {/* Display Hero Title & Description */}
            <div className="flex flex-col gap-space-xs">
              <h1 className="font-display-hero text-display-hero text-on-surface tracking-tight text-3xl sm:text-4xl">
                {isEditMode ? 'Update Your Dietary Calibration' : 'Let’s personalize NutriSense for you'}
              </h1>
              <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl leading-relaxed">
                Packaged foods hide sugars, sodium, and additives under complex names. Sharing your health parameters enables our clinical engine to interpret label facts directly for your body.
              </p>
            </div>

            {/* 3 Step Cards Grid (Driven by Real State) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
              {/* Step 1: About You */}
              <div
                onClick={() => setCurrentStep(1)}
                className={`rounded-xl p-space-lg flex flex-col justify-between gap-space-md transition-all cursor-pointer ${
                  currentStep === 1
                    ? 'bg-surface-container-high border-2 border-primary shadow-sm ring-1 ring-primary/20'
                    : 'bg-surface-container-low hover:bg-surface-container border border-surface-variant/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-label-sm text-label-sm uppercase tracking-wider font-bold ${
                      currentStep === 1 ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    {currentStep === 1 ? 'Step 1 • Current' : step1Progress === 100 ? 'Step 1 • Done' : 'Step 1'}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-label-md text-label-md font-bold ${
                      currentStep === 1
                        ? 'bg-primary text-on-primary'
                        : step1Progress === 100
                        ? 'bg-primary-container text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {step1Progress === 100 && currentStep !== 1 ? '✓' : '1'}
                  </span>
                </div>
                <div className="flex flex-col gap-space-xs">
                  <div
                    className={`flex items-center gap-space-xs ${
                      currentStep === 1 ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">
                      person_outline
                    </span>
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      About you
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Age, biological sex baseline, and preferred language.
                  </p>
                </div>
                <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-300"
                    style={{ width: `${step1Progress}%` }}
                  />
                </div>
              </div>

              {/* Step 2: Health Conditions */}
              <div
                onClick={() => setCurrentStep(2)}
                className={`rounded-xl p-space-lg flex flex-col justify-between gap-space-md transition-all cursor-pointer ${
                  currentStep === 2
                    ? 'bg-surface-container-high border-2 border-primary shadow-sm ring-1 ring-primary/20'
                    : 'bg-surface-container-low hover:bg-surface-container border border-surface-variant/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-label-sm text-label-sm uppercase tracking-wider font-bold ${
                      currentStep === 2 ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    {currentStep === 2 ? 'Step 2 • Current' : step2Progress === 100 ? 'Step 2 • Done' : 'Step 2'}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-label-md text-label-md font-bold ${
                      currentStep === 2
                        ? 'bg-primary text-on-primary'
                        : step2Progress === 100
                        ? 'bg-primary-container text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {step2Progress === 100 && currentStep !== 2 ? '✓' : '2'}
                  </span>
                </div>
                <div className="flex flex-col gap-space-xs">
                  <div
                    className={`flex items-center gap-space-xs ${
                      currentStep === 2 ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">
                      cardiology
                    </span>
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      Health conditions
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Type 2 diabetes, hypertension, renal care, lipid profile, or thyroid health.
                  </p>
                </div>
                <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-300"
                    style={{ width: `${step2Progress}%` }}
                  />
                </div>
              </div>

              {/* Step 3: Allergies & Diet */}
              <div
                onClick={() => setCurrentStep(3)}
                className={`rounded-xl p-space-lg flex flex-col justify-between gap-space-md transition-all cursor-pointer ${
                  currentStep === 3
                    ? 'bg-surface-container-high border-2 border-primary shadow-sm ring-1 ring-primary/20'
                    : 'bg-surface-container-low hover:bg-surface-container border border-surface-variant/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-label-sm text-label-sm uppercase tracking-wider font-bold ${
                      currentStep === 3 ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    {currentStep === 3 ? 'Step 3 • Current' : step3Progress === 100 ? 'Step 3 • Done' : 'Step 3'}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-label-md text-label-md font-bold ${
                      currentStep === 3
                        ? 'bg-primary text-on-primary'
                        : step3Progress === 100
                        ? 'bg-primary-container text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {step3Progress === 100 && currentStep !== 3 ? '✓' : '3'}
                  </span>
                </div>
                <div className="flex flex-col gap-space-xs">
                  <div
                    className={`flex items-center gap-space-xs ${
                      currentStep === 3 ? 'text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">
                      no_food
                    </span>
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      Allergies &amp; diet
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Nut, gluten, lactose alerts alongside dietary bounds like Halal, Jain, or Pure Veg.
                  </p>
                </div>
                <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-300"
                    style={{ width: `${step3Progress}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Step Form Content Panel (Constructed with shared components & tokens) */}
            <div className="p-space-lg rounded-xl bg-surface-container-low/70 border border-surface-variant/50 flex flex-col gap-space-md">
              {/* Step 1: About You Form */}
              {currentStep === 1 && (
                <div className="flex flex-col gap-space-md">
                  <div className="flex items-center gap-2 border-b border-surface-variant/40 pb-2">
                    <span className="material-symbols-outlined text-primary text-[20px]">
                      badge
                    </span>
                    <h3 className="font-headline-sm text-headline-sm text-on-surface">
                      Personal Baseline Parameters
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md">
                    {/* Age Input */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="onboarding-age"
                        className="font-label-sm text-label-sm text-on-surface font-semibold flex items-center justify-between"
                      >
                        Chronological Age
                        <span className="font-label-sm text-[11px] text-on-surface-variant font-normal">
                          Years (18–120)
                        </span>
                      </label>
                      <input
                        id="onboarding-age"
                        type="number"
                        min="1"
                        max="120"
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder="e.g. 58"
                        className="w-full h-[48px] px-4 bg-surface-container-lowest rounded-xl font-body-md text-on-surface placeholder:text-outline border border-surface-variant focus:outline-none focus:ring-2 focus:ring-primary transition-all"
                      />
                    </div>

                    {/* Biological Sex Chips */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-sm text-label-sm text-on-surface font-semibold">
                        Biological Sex Baseline
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {GENDER_OPTIONS.map((opt) => (
                          <Chip
                            key={opt}
                            label={opt}
                            active={gender === opt}
                            variant={gender === opt ? 'optimal' : 'neutral'}
                            onClick={() => setGender(opt)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Preferred Language */}
                  <div className="flex flex-col gap-1.5 pt-2">
                    <label className="font-label-sm text-label-sm text-on-surface font-semibold">
                      Preferred Language for Clinical Advice
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Chip
                        label="English"
                        active={language === 'en'}
                        variant={language === 'en' ? 'optimal' : 'neutral'}
                        onClick={() => setLanguage('en')}
                      />
                      <Chip
                        label="हिंदी (Hindi)"
                        active={language === 'hi'}
                        variant={language === 'hi' ? 'optimal' : 'neutral'}
                        onClick={() => setLanguage('hi')}
                      />
                      <Chip
                        label="العربية (Arabic)"
                        active={language === 'ar'}
                        variant={language === 'ar' ? 'optimal' : 'neutral'}
                        onClick={() => setLanguage('ar')}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Health Conditions Form */}
              {currentStep === 2 && (
                <div className="flex flex-col gap-space-md">
                  <div className="flex items-center justify-between border-b border-surface-variant/40 pb-2 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-primary text-[20px]">
                        cardiology
                      </span>
                      <h3 className="font-headline-sm text-headline-sm text-on-surface">
                        Chronic Conditions &amp; Metabolic Profile
                      </h3>
                    </div>
                    <span className="font-label-sm text-[12px] text-on-surface-variant">
                      {selectedConditions.length} selected
                    </span>
                  </div>

                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Select your active clinical conditions to calibrate glycemic peaks, sodium intake limits, and high-risk additive contraindications:
                  </p>

                  <div className="flex flex-wrap gap-2.5">
                    {HEALTH_CONDITIONS.map((cond) => {
                      const isSelected = selectedConditions.includes(cond.id);
                      return (
                        <Chip
                          key={cond.id}
                          label={cond.label}
                          subLabel={cond.subLabel}
                          active={isSelected}
                          variant={isSelected ? 'optimal' : 'neutral'}
                          onClick={() => toggleCondition(cond.id)}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 3: Allergies & Dietary Restrictions Form */}
              {currentStep === 3 && (
                <div className="flex flex-col gap-space-lg">
                  {/* Allergies Section */}
                  <div className="flex flex-col gap-space-sm">
                    <div className="flex items-center justify-between border-b border-surface-variant/40 pb-2 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-tertiary text-[20px]">
                          warning_amber
                        </span>
                        <h3 className="font-headline-sm text-headline-sm text-on-surface">
                          Allergens (Zero-Tolerance Warnings)
                        </h3>
                      </div>
                      <span className="font-label-sm text-[12px] text-tertiary font-semibold">
                        {selectedAllergies.length} allergen triggers
                      </span>
                    </div>

                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Flagged items will immediately trigger Red-Alert tripwires upon optical recognition:
                    </p>

                    <div className="flex flex-wrap gap-2.5">
                      {ALLERGY_OPTIONS.map((allergy) => {
                        const isSelected = selectedAllergies.includes(allergy.id);
                        return (
                          <Chip
                            key={allergy.id}
                            label={allergy.label}
                            subLabel={allergy.subLabel}
                            active={isSelected}
                            variant={isSelected ? 'danger' : 'neutral'}
                            onClick={() => toggleAllergy(allergy.id)}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Dietary Bounds Section */}
                  <div className="flex flex-col gap-space-sm">
                    <div className="flex items-center justify-between border-b border-surface-variant/40 pb-2 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary text-[20px]">
                          restaurant
                        </span>
                        <h3 className="font-headline-sm text-headline-sm text-on-surface">
                          Dietary Preferences &amp; Bounds
                        </h3>
                      </div>
                      <span className="font-label-sm text-[12px] text-on-surface-variant">
                        {selectedDiet.length} active
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      {DIETARY_RESTRICTIONS.map((diet) => {
                        const isSelected = selectedDiet.includes(diet.id);
                        return (
                          <Chip
                            key={diet.id}
                            label={diet.label}
                            subLabel={diet.subLabel}
                            active={isSelected}
                            variant={isSelected ? 'optimal' : 'neutral'}
                            onClick={() => toggleDiet(diet.id)}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Required Local Storage Consent Checkbox */}
                  <div
                    className={`p-4 rounded-xl transition-all border ${
                      consentError
                        ? 'bg-error-container/40 border-error'
                        : 'bg-surface-container border-surface-variant/60'
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer select-none">
                      <input
                        id="consent-checkbox"
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => {
                          setConsentChecked(e.target.checked);
                          if (consentError) setConsentError(false);
                        }}
                        className="w-5 h-5 rounded text-primary focus:ring-primary border-outline mt-0.5 cursor-pointer shrink-0"
                      />
                      <div className="flex flex-col">
                        <span className="font-label-md text-label-md text-on-surface font-semibold">
                          I agree to my health information being stored on this device to personalize results
                        </span>
                        <span className="font-body-sm text-[13px] text-on-surface-variant mt-0.5">
                          NutriSense stores your age, conditions, and allergies strictly in this browser’s local storage. Data is never sent to external servers and can be wiped at any time.
                        </span>
                      </div>
                    </label>
                    {consentError && (
                      <span className="font-label-sm text-[12px] text-error font-semibold flex items-center gap-1 mt-2">
                        <span className="material-symbols-outlined text-[14px]">error</span>
                        Consent is required to save personalized parameters on this device.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 12-Column Benefit & Privacy Split */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-space-md">
              {/* Left Column: What this unlocks for you */}
              <div className="md:col-span-7 bg-surface-container-low rounded-xl p-space-lg flex flex-col justify-between gap-space-md border border-surface-variant/30">
                <div className="flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-primary text-[20px]">
                    insights
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface">
                    What this unlocks for you
                  </span>
                </div>

                <div className="flex flex-col gap-space-sm">
                  <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-lowest shadow-sm">
                    <div className="w-6 h-6 rounded-full bg-primary-fixed flex items-center justify-center text-primary shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[16px]">
                        ecg_heart
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label-md text-label-md text-on-surface font-semibold">
                        Tailored Glycemic &amp; Sodium Safe Thresholds
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Real-time danger zone alerts calibrated against your clinical markers.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-lowest shadow-sm">
                    <div className="w-6 h-6 rounded-full bg-surface-variant flex items-center justify-center text-primary shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[16px]">
                        document_scanner
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label-md text-label-md text-on-surface font-semibold">
                        Multi-Script Packaging OCR (EN / HI / AR)
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Translates technical additive E-numbers and hidden sugars into clear vernacular terms.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-lowest shadow-sm">
                    <div className="w-6 h-6 rounded-full bg-secondary-fixed flex items-center justify-center text-secondary shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[16px]">
                        warning_amber
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label-md text-label-md text-on-surface font-semibold">
                        Immediate Red-Alert Trigger Warnings
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Instant stop-cards before consumption for contraindicated ingredients.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Real Condition Tags Generated Dynamically */}
                {activeConditionTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-space-xs pt-1">
                    {activeConditionTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-space-sm py-space-xs rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-semibold border border-primary/20 shadow-sm"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Clinical Privacy Shield with Factual Claims */}
              <div className="md:col-span-5 bg-surface-container rounded-xl p-space-lg flex flex-col justify-between gap-space-md border border-surface-variant/30">
                <div className="flex items-center gap-space-xs text-primary">
                  <span className="material-symbols-outlined text-[24px]">
                    shield
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface">
                    Clinical Privacy Shield
                  </span>
                </div>

                <div className="flex flex-col gap-space-sm">
                  <p className="font-body-md text-body-md text-on-surface font-medium leading-relaxed">
                    “We use your health parameters solely to score packaged ingredients for your well-being. Data stays on this device and can be cleared at any time.”
                  </p>

                  <div className="flex flex-col gap-space-xs bg-surface-container-lowest p-space-md rounded-lg shadow-sm border border-surface-variant/30">
                    <div className="flex items-center gap-space-xs text-primary font-label-sm text-label-sm font-semibold">
                      <span className="material-symbols-outlined text-[16px]">
                        lock
                      </span>
                      Local On-Device Storage
                    </div>
                    <p className="font-body-sm text-[13px] leading-5 text-on-surface-variant">
                      Medical parameters are collected strictly to personalize nutrition results. Data stays in your browser and is never uploaded or shared with advertisers.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm">
                  <span className="material-symbols-outlined text-primary text-[18px]">
                    verified_user
                  </span>
                  <span>Browser Storage Mode Active</span>
                </div>
              </div>
            </div>

            {/* Bottom Actions Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md pt-space-md border-t border-surface-variant/40">
              <button
                type="button"
                onClick={handleSkipForNow}
                className="font-label-md text-label-md text-on-surface-variant hover:text-on-surface transition-colors order-2 sm:order-1 text-center sm:text-left py-space-sm cursor-pointer underline sm:no-underline"
              >
                Skip for now, explore with default profile
              </button>

              <div className="flex items-center gap-space-sm order-1 sm:order-2 flex-wrap sm:flex-nowrap">
                {currentStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep((s) => s - 1)}
                    className="w-full sm:w-auto px-space-lg py-space-md rounded-xl font-label-lg text-label-lg bg-surface-container hover:bg-surface-variant text-on-surface transition-colors cursor-pointer"
                  >
                    ← Previous
                  </button>
                )}

                {currentStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentStep((s) => s + 1)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-space-sm px-space-xl py-space-md bg-primary hover:bg-primary-container text-on-primary font-label-lg text-label-lg rounded-xl shadow-md transition-all hover:shadow-lg active:scale-[0.99] cursor-pointer"
                  >
                    <span>Next: {currentStep === 1 ? 'Health conditions' : 'Allergies & diet'}</span>
                    <span className="material-symbols-outlined text-[20px]">
                      arrow_forward
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-space-sm px-space-xl py-space-md bg-primary hover:bg-primary-container text-on-primary font-label-lg text-label-lg rounded-xl shadow-md transition-all hover:shadow-lg active:scale-[0.99] cursor-pointer"
                  >
                    <span>{isEditMode ? 'Update My Profile' : 'Save & Calibrate Profile'}</span>
                    <span className="material-symbols-outlined text-[20px]">
                      check
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Attestation Strip with Truthful Data */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-space-sm px-space-sm text-on-surface-variant font-label-sm text-label-sm">
          <div className="flex items-center gap-space-xs">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span>On-Device Security • Local Browser Persistence</span>
          </div>
          <div className="flex items-center gap-space-md">
            <span>Nutritional Calibration Engine</span>
            <span>·</span>
            <span>Version 3.4.2</span>
          </div>
        </div>
      </div>
    </div>
  );
};
