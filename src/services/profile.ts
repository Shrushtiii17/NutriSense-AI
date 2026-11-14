export interface ClinicalProfile {
  userId: string;
  name: string;
  age?: number;
  gender?: string;
  preferredLanguage?: string;
  conditions: string[];
  allergies: string[];
  dietaryRestrictions: string[];
  isSkipped?: boolean;
  consentGiven: boolean;
  updatedAt: string;
}

const PROFILE_STORAGE_PREFIX = 'nutrisense_profile_';

/**
 * Retrieves the stored clinical profile for a specific user.
 */
export function getProfile(userId: string): ClinicalProfile | null {
  try {
    const raw = localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ClinicalProfile;
  } catch {
    return null;
  }
}

/**
 * Saves or updates a user's clinical calibration profile.
 */
export function saveProfile(profile: ClinicalProfile): void {
  try {
    localStorage.setItem(
      `${PROFILE_STORAGE_PREFIX}${profile.userId}`,
      JSON.stringify(profile)
    );
  } catch {
    // storage unavailable
  }
}

/**
 * Saves an empty uncalibrated profile when user clicks "Skip for now".
 */
export function saveEmptyProfile(userId: string, name: string): ClinicalProfile {
  const empty: ClinicalProfile = {
    userId,
    name,
    conditions: [],
    allergies: [],
    dietaryRestrictions: [],
    isSkipped: true,
    consentGiven: false,
    updatedAt: new Date().toISOString(),
  };
  saveProfile(empty);
  return empty;
}

/**
 * Checks whether any profile record exists for this user in localStorage.
 */
export function hasSavedProfile(userId: string): boolean {
  return getProfile(userId) !== null;
}

/**
 * Checks whether the user has calibrated real clinical parameters.
 * If user skipped, returns false ("Results are not personalized").
 */
export function isProfilePersonalized(userId: string): boolean {
  const profile = getProfile(userId);
  if (!profile || profile.isSkipped) {
    return false;
  }
  return (
    (profile.conditions && profile.conditions.length > 0) ||
    (profile.allergies && profile.allergies.length > 0) ||
    (profile.dietaryRestrictions && profile.dietaryRestrictions.length > 0) ||
    typeof profile.age === 'number'
  );
}

/**
 * Deletes a stored profile from localStorage.
 */
export function clearProfile(userId: string): void {
  try {
    localStorage.removeItem(`${PROFILE_STORAGE_PREFIX}${userId}`);
  } catch {
    // storage unavailable
  }
}

export const profileService = {
  getProfile,
  saveProfile,
  saveEmptyProfile,
  hasSavedProfile,
  isProfilePersonalized,
  clearProfile,
};

export default profileService;
