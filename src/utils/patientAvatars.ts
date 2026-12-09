import type { ClinicalAvatarKey } from '../data/clinicalCaseData';
import maleAdultImg from '../assets/images/patient_male_adult_1796839481166.jpg';
import femaleAdultImg from '../assets/images/patient_female_adult_1796839480783.jpg';
import maleSeniorImg from '../assets/images/patient_male_senior_1796839483723.jpg';
import femaleYoungImg from '../assets/images/patient_female_young_1796839481158.jpg';

export const PATIENT_AVATAR_MAP: Record<ClinicalAvatarKey, string> = {
  male_adult: maleAdultImg,
  female_adult: femaleAdultImg,
  male_senior: maleSeniorImg,
  female_young: femaleYoungImg,
};

export function getPatientAvatarSrc(key?: ClinicalAvatarKey): string {
  if (!key) return maleAdultImg;
  return PATIENT_AVATAR_MAP[key] || maleAdultImg;
}
