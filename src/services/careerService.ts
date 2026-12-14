import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { appletDb, db, handleFirestoreError, OperationType } from '../firebase';
import {
  CVData,
  Opportunity,
  OrganizationProfile,
  ProfileViewRecord,
  WorkProfile,
  WorkProfileRating,
} from '../types';
import { writeDocToAllDbs } from './firebaseDataService';
import { pickDefaultTemplateForUser } from '../utils/cvPdfGenerator';

function toTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.toDate === 'function') return val.toDate().getTime();
  return 0;
}

export function extractEmailFromText(text?: string | null): string {
  if (!text) return '';
  const match = String(text).match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : '';
}

// =============================================================================
// ORGANIZATIONS & ELIGIBLE MEMBER MANAGEMENT (UP TO 3 MEMBER EMAILS)
// =============================================================================

export function normalizeOrganizationMembers(emails: string[], ownerEmail?: string): string[] {
  const seen = new Set<string>();
  const cleanOwner = (ownerEmail || '').trim().toLowerCase();
  const out: string[] = [];
  for (const raw of emails) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) continue;
    if (clean === cleanOwner) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 3) break;
  }
  return out;
}

export function isUserEligibleForOrganization(
  org: OrganizationProfile,
  user?: { id?: string; email?: string } | null
): boolean {
  if (!user) return false;
  const uid = String(user.id || '').trim();
  const email = String(user.email || '').trim().toLowerCase();
  if (uid && org.ownerUid === uid) return true;
  if (email && org.ownerEmail?.toLowerCase() === email) return true;
  if (email && Array.isArray(org.memberEmails)) {
    return org.memberEmails.some((m) => String(m || '').trim().toLowerCase() === email);
  }
  return false;
}

export async function saveOrganizationProfile(params: {
  id?: string;
  name: string;
  email: string;
  location: string;
  website?: string;
  description?: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName?: string;
  memberEmails: string[];
}): Promise<OrganizationProfile> {
  const nowIso = new Date().toISOString();
  const orgId =
    params.id?.trim() ||
    `org_${params.ownerUid.slice(0, 12)}_${Date.now().toString(36)}`;
  const normalizedOwnerEmail = params.ownerEmail.trim().toLowerCase();
  const normalizedMembers = normalizeOrganizationMembers(
    params.memberEmails || [],
    normalizedOwnerEmail
  );

  let createdAt = nowIso;
  if (params.id && appletDb) {
    try {
      const existingSnap = await getDoc(doc(appletDb, 'organizations', orgId));
      if (existingSnap.exists() && existingSnap.data()?.createdAt) {
        createdAt = String(existingSnap.data().createdAt);
      }
    } catch {}
  }

  const orgDoc: OrganizationProfile = {
    id: orgId,
    name: params.name.trim().slice(0, 200),
    email: params.email.trim().slice(0, 200),
    location: params.location.trim().slice(0, 200),
    website: (params.website || '').trim().slice(0, 500),
    description: (params.description || '').trim().slice(0, 2000),
    ownerUid: params.ownerUid,
    ownerEmail: normalizedOwnerEmail.slice(0, 200),
    ownerName: (params.ownerName || '').trim().slice(0, 150),
    memberEmails: normalizedMembers,
    createdAt,
    updatedAt: nowIso,
  };

  try {
    await writeDocToAllDbs('organizations', orgId, orgDoc, false);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}`);
    throw err;
  }
  return orgDoc;
}

export function subscribeOrganizations(
  onUpdate: (orgs: OrganizationProfile[]) => void
): () => void {
  const map = new Map<string, OrganizationProfile>();

  const emit = () => {
    const list = Array.from(map.values()).sort(
      (a, b) => toTimestampMs(b.updatedAt || b.createdAt) - toTimestampMs(a.updatedAt || a.createdAt)
    );
    onUpdate(list);
  };

  const unsubs: Array<() => void> = [];
  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const q = query(collection(targetDb, 'organizations'), limit(100));
      const u = onSnapshot(
        q,
        (snap) => {
          snap.forEach((d) => {
            const data = d.data() as OrganizationProfile;
            if (!data?.name) return;
            const item: OrganizationProfile = { ...data, id: d.id };
            const prev = map.get(d.id);
            if (!prev || toTimestampMs(item.updatedAt) >= toTimestampMs(prev.updatedAt)) {
              map.set(d.id, item);
            }
          });
          emit();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'organizations');
        }
      );
      unsubs.push(u);
    } catch {}
  }

  return () => unsubs.forEach((u) => u());
}

export async function getUserPrimaryOrganization(user?: {
  id?: string;
  email?: string;
} | null): Promise<OrganizationProfile | null> {
  if (!user?.id && !user?.email) return null;
  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const snap = await getDocs(query(collection(targetDb, 'organizations'), limit(100)));
      const matches: OrganizationProfile[] = [];
      snap.forEach((d) => {
        const org = { ...(d.data() as OrganizationProfile), id: d.id };
        if (isUserEligibleForOrganization(org, user)) {
          matches.push(org);
        }
      });
      if (matches.length > 0) {
        matches.sort((a, b) => toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt));
        return matches[0];
      }
    } catch {}
  }
  return null;
}

export async function createOrganizationOpportunity(params: {
  organization: OrganizationProfile;
  postedByUid: string;
  postedByName: string;
  title: string;
  opportunityType: 'job' | 'internship' | 'scholarship';
  typeLabel: string;
  location: string;
  rate: string;
  specialty: string;
  deadline: string;
  experienceLevel: string;
  urgent: boolean;
  employerEmail: string;
  description: string;
  requirements: string[];
  howToApply?: string;
  link?: string;
}): Promise<Opportunity> {
  const nowIso = new Date().toISOString();
  const oppId = `org_opp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = params.employerEmail.trim() || params.organization.email;

  const oppPayload = {
    title: params.title.trim(),
    organisation: params.organization.name,
    organization: params.organization.name,
    organizationId: params.organization.id,
    postedByUid: params.postedByUid,
    postedByName: params.postedByName,
    employerEmail: email,
    contactInfo: email,
    location: params.location.trim() || params.organization.location || 'Nigeria / Remote',
    type: params.typeLabel,
    opportunityType: params.opportunityType,
    rate: params.rate.trim() || 'Competitive',
    salaryOrAmount: params.rate.trim() || 'Competitive',
    specialty: params.specialty.trim() || 'Diagnostic Radiography',
    deadline: params.deadline.trim() || 'Open until filled',
    experienceLevel: params.experienceLevel.trim() || 'Qualified / Intern',
    urgent: Boolean(params.urgent),
    description: params.description.trim(),
    requirements: params.requirements.filter((r) => Boolean(r.trim())),
    howToApply:
      params.howToApply?.trim() ||
      `Send CV directly via StudiRad or email ${email}`,
    link: (params.link || '').trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await writeDocToAllDbs('opportunities', oppId, oppPayload, false);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `opportunities/${oppId}`);
    throw err;
  }

  return {
    id: oppId,
    title: oppPayload.title,
    organisation: oppPayload.organisation,
    location: oppPayload.location,
    type: oppPayload.type,
    rate: oppPayload.rate,
    specialty: oppPayload.specialty,
    deadline: oppPayload.deadline,
    experienceLevel: oppPayload.experienceLevel,
    urgent: oppPayload.urgent,
    description: oppPayload.description,
    requirements: oppPayload.requirements,
    howToApply: oppPayload.howToApply,
    employerEmail: oppPayload.employerEmail,
    contactInfo: oppPayload.contactInfo,
    organizationId: oppPayload.organizationId,
    postedByUid: oppPayload.postedByUid,
    postedByName: oppPayload.postedByName,
    opportunityType: oppPayload.opportunityType,
    link: oppPayload.link,
    createdAt: nowIso,
  };
}

// =============================================================================
// WORK AVAILABILITY PROFILE, CV & CREDENTIALS VAULT
// =============================================================================

export async function saveWorkProfile(
  profile: Omit<WorkProfile, 'createdAt' | 'updatedAt' | 'averageRating' | 'ratingCount'> & {
    createdAt?: string;
  }
): Promise<WorkProfile> {
  const nowIso = new Date().toISOString();
  const userId = profile.userId;
  const clampedSelfRating = Math.min(5, Math.max(1, Number(profile.selfRating) || 5));

  // Preserve existing ratings aggregate if external ratings already exist
  let existingCreatedAt = profile.createdAt || nowIso;
  let existingAvg = clampedSelfRating;
  let existingCount = 1;
  let existingViewsCount = profile.profileViewsCount || 0;

  try {
    const ratingSnaps = appletDb
      ? await getDocs(
          query(
            collection(appletDb, 'work_ratings'),
            where('targetUserId', '==', userId),
            limit(200)
          )
        )
      : null;

    const scoreMap = new Map<string, number>();
    scoreMap.set(userId, clampedSelfRating);

    ratingSnaps?.forEach((d) => {
      const data = d.data() as WorkProfileRating;
      if (data?.raterUserId && typeof data.score === 'number') {
        scoreMap.set(data.raterUserId, data.score);
      }
    });

    const scores = Array.from(scoreMap.values());
    existingCount = scores.length;
    existingAvg = Number(
      (scores.reduce((acc, n) => acc + n, 0) / Math.max(1, existingCount)).toFixed(1)
    );
  } catch {}

  if (appletDb) {
    try {
      const existingSnap = await getDoc(doc(appletDb, 'work_profiles', userId));
      if (existingSnap.exists()) {
        const prev = existingSnap.data();
        if (prev?.createdAt) existingCreatedAt = String(prev.createdAt);
        if (typeof prev?.profileViewsCount === 'number') {
          existingViewsCount = Math.max(existingViewsCount, prev.profileViewsCount);
        }
      }
    } catch {}
  }

  // Also record selfRating inside work_ratings so leaderboard aggregation stays consistent
  const selfRatingDoc: WorkProfileRating = {
    id: `${userId}_${userId}`,
    targetUserId: userId,
    raterUserId: userId,
    raterName: profile.fullName,
    score: clampedSelfRating,
    updatedAt: nowIso,
  };
  writeDocToAllDbs('work_ratings', selfRatingDoc.id, selfRatingDoc, false).catch(() => {});

  const safeFullName = (profile.fullName || '').trim().slice(0, 150);
  const safeEmail = (profile.email || '').trim().slice(0, 200);

  const finalProfile: WorkProfile = {
    ...profile,
    id: userId,
    fullName: safeFullName,
    email: safeEmail,
    cvTemplateId: profile.cvTemplateId || pickDefaultTemplateForUser(userId),
    selfRating: clampedSelfRating,
    averageRating: existingAvg,
    ratingCount: existingCount,
    profileViewsCount: existingViewsCount,
    createdAt: existingCreatedAt,
    updatedAt: nowIso,
  };

  try {
    await writeDocToAllDbs('work_profiles', userId, finalProfile, false);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `work_profiles/${userId}`);
    throw err;
  }

  try {
    localStorage.setItem(`studirad_work_profile_${userId}`, JSON.stringify(finalProfile));
  } catch {}

  return finalProfile;
}

export function subscribeUserWorkProfile(
  userId: string | undefined,
  onUpdate: (profile: WorkProfile | null) => void
): () => void {
  if (!userId) {
    onUpdate(null);
    return () => {};
  }

  try {
    const cached = localStorage.getItem(`studirad_work_profile_${userId}`);
    if (cached) onUpdate(JSON.parse(cached) as WorkProfile);
  } catch {}

  const unsubs: Array<() => void> = [];
  let latestProfile: WorkProfile | null = null;

  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const ref = doc(targetDb, 'work_profiles', userId);
      const u = onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) return;
          const incoming = { ...(snap.data() as WorkProfile), id: snap.id };
          if (
            !latestProfile ||
            toTimestampMs(incoming.updatedAt) >= toTimestampMs(latestProfile.updatedAt)
          ) {
            latestProfile = incoming;
            try {
              localStorage.setItem(`studirad_work_profile_${userId}`, JSON.stringify(incoming));
            } catch {}
            onUpdate(incoming);
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `work_profiles/${userId}`);
        }
      );
      unsubs.push(u);
    } catch {}
  }

  return () => unsubs.forEach((u) => u());
}

export async function syncCachedWorkProfileIfMissing(userId?: string): Promise<void> {
  if (!userId || !appletDb) return;
  try {
    const raw = localStorage.getItem(`studirad_work_profile_${userId}`);
    if (!raw) return;
    const cached = JSON.parse(raw) as WorkProfile;
    if (!cached?.fullName || !cached?.email) return;
    const snap = await getDoc(doc(appletDb, 'work_profiles', userId));
    if (!snap.exists()) {
      await saveWorkProfile(cached);
    }
  } catch {}
}

/**
 * Subscribes to all publicly posted Available-for-Work profiles,
 * ranked strictly by highest rating first so top-rated candidates lead the showcase.
 */
export function subscribeAvailableWorkProfiles(
  onUpdate: (profiles: WorkProfile[]) => void
): () => void {
  const map = new Map<string, WorkProfile>();

  const emit = () => {
    const list = Array.from(map.values())
      .filter((p) => p.isAvailable && p.publicConsentAccepted)
      .sort((a, b) => {
        const ratingDiff = (Number(b.averageRating) || Number(b.selfRating) || 0) -
          (Number(a.averageRating) || Number(a.selfRating) || 0);
        if (Math.abs(ratingDiff) > 0.001) return ratingDiff;
        const countDiff = (b.ratingCount || 0) - (a.ratingCount || 0);
        if (countDiff !== 0) return countDiff;
        return toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
      });
    onUpdate(list);
  };

  const unsubs: Array<() => void> = [];
  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const q = query(collection(targetDb, 'work_profiles'), limit(120));
      const u = onSnapshot(
        q,
        (snap) => {
          snap.forEach((d) => {
            const data = d.data() as WorkProfile;
            if (!data?.fullName) return;
            const item: WorkProfile = { ...data, id: d.id };
            const prev = map.get(d.id);
            if (!prev || toTimestampMs(item.updatedAt) >= toTimestampMs(prev.updatedAt)) {
              map.set(d.id, item);
            }
          });
          emit();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'work_profiles');
        }
      );
      unsubs.push(u);
    } catch {}
  }

  return () => unsubs.forEach((u) => u());
}

// =============================================================================
// REAL WORK PROFILE RATINGS
// =============================================================================

export async function submitWorkProfileRating(params: {
  targetUserId: string;
  raterUserId: string;
  raterName?: string;
  score: number;
}): Promise<{ averageRating: number; ratingCount: number }> {
  const clamped = Math.min(5, Math.max(1, Math.round(params.score)));
  const ratingId = `${params.targetUserId}_${params.raterUserId}`;
  const nowIso = new Date().toISOString();

  const ratingDoc: WorkProfileRating = {
    id: ratingId,
    targetUserId: params.targetUserId,
    raterUserId: params.raterUserId,
    raterName: params.raterName || 'StudiRad Member',
    score: clamped,
    updatedAt: nowIso,
  };

  await writeDocToAllDbs('work_ratings', ratingId, ratingDoc, false);

  const scoreMap = new Map<string, number>();
  scoreMap.set(params.raterUserId, clamped);

  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const snap = await getDocs(
        query(
          collection(targetDb, 'work_ratings'),
          where('targetUserId', '==', params.targetUserId),
          limit(200)
        )
      );
      snap.forEach((d) => {
        const data = d.data() as WorkProfileRating;
        if (data?.raterUserId && typeof data.score === 'number') {
          scoreMap.set(data.raterUserId, data.score);
        }
      });
    } catch {}
  }

  const vals = Array.from(scoreMap.values());
  const ratingCount = vals.length;
  const averageRating = Number(
    (vals.reduce((a, b) => a + b, 0) / Math.max(1, ratingCount)).toFixed(1)
  );

  await writeDocToAllDbs(
    'work_profiles',
    params.targetUserId,
    {
      averageRating,
      ratingCount,
      ...(params.raterUserId === params.targetUserId ? { selfRating: clamped } : {}),
      updatedAt: nowIso,
    },
    false
  );

  return { averageRating, ratingCount };
}

// =============================================================================
// REAL PROFILE VIEWS TRACKING
// =============================================================================

export async function recordProfileView(params: {
  targetUserId: string;
  viewer: {
    id: string;
    fullName: string;
    qualification: string;
    email?: string;
  };
  viewerOrganization?: string;
}): Promise<void> {
  const { targetUserId, viewer, viewerOrganization } = params;
  if (!targetUserId || !viewer?.id || viewer.id === targetUserId) return;

  const viewId = `${targetUserId}_${viewer.id}`;
  const nowIso = new Date().toISOString();

  let resolvedOrg = (viewerOrganization || '').trim();
  if (!resolvedOrg) {
    const org = await getUserPrimaryOrganization({ id: viewer.id, email: viewer.email });
    if (org?.name) resolvedOrg = org.name;
  }

  const record: ProfileViewRecord = {
    id: viewId,
    targetUserId,
    viewerUid: viewer.id,
    viewerName: viewer.fullName || 'StudiRad Member',
    viewerQualification: viewer.qualification || 'Healthcare Professional',
    ...(resolvedOrg ? { viewerOrganization: resolvedOrg } : {}),
    viewedAt: nowIso,
  };

  try {
    await writeDocToAllDbs('profile_views', viewId, record, false);

    // Update accurate count on work_profile document
    if (appletDb) {
      const snap = await getDocs(
        query(
          collection(appletDb, 'profile_views'),
          where('targetUserId', '==', targetUserId),
          limit(500)
        )
      );
      await setDoc(
        doc(appletDb, 'work_profiles', targetUserId),
        { profileViewsCount: snap.size },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profile_views/${viewId}`);
  }
}

export function subscribeProfileViewsForUser(
  targetUserId: string | undefined,
  onUpdate: (views: ProfileViewRecord[]) => void
): () => void {
  if (!targetUserId) {
    onUpdate([]);
    return () => {};
  }

  const map = new Map<string, ProfileViewRecord>();
  const emit = () => {
    const list = Array.from(map.values()).sort(
      (a, b) => toTimestampMs(b.viewedAt) - toTimestampMs(a.viewedAt)
    );
    onUpdate(list);
  };

  const unsubs: Array<() => void> = [];
  for (const targetDb of [appletDb, db].filter(Boolean)) {
    try {
      const q = query(
        collection(targetDb, 'profile_views'),
        where('targetUserId', '==', targetUserId),
        limit(200)
      );
      const u = onSnapshot(
        q,
        (snap) => {
          snap.forEach((d) => {
            const data = d.data() as ProfileViewRecord;
            if (!data?.viewerName) return;
            const prev = map.get(d.id);
            if (!prev || toTimestampMs(data.viewedAt) >= toTimestampMs(prev.viewedAt)) {
              map.set(d.id, { ...data, id: d.id });
            }
          });
          emit();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'profile_views');
        }
      );
      unsubs.push(u);
    } catch {}
  }

  return () => unsubs.forEach((u) => u());
}

// =============================================================================
// EMAIL HELPERS (MAILTO FOR CV & GOOGLE DRIVE CREDENTIALS)
// =============================================================================

export function createEmptyCVData(defaults?: {
  fullName?: string;
  email?: string;
  qualification?: string;
}): CVData {
  return {
    fullName: defaults?.fullName || '',
    email: defaults?.email || '',
    phone: '',
    location: '',
    headline: defaults?.qualification || '',
    summary: '',
    experience: [
      {
        id: 'exp_1',
        role: '',
        organization: '',
        period: '',
        highlights: '',
      },
    ],
    education: [
      {
        id: 'edu_1',
        degree: '',
        institution: '',
        year: '',
        details: '',
      },
    ],
    certifications: [],
    memberships: [],
    interests: [],
    skills: [],
    additionalInfo: '',
  };
}

export function buildSendCvMailto(params: {
  recipientEmail: string;
  opportunity: Opportunity;
  workProfile: WorkProfile;
}): string {
  const { recipientEmail, opportunity, workProfile } = params;
  const cv = workProfile.cvData;
  const subject = `Application: ${opportunity.title} — ${cv.fullName || workProfile.fullName}`;

  const expLines = (cv.experience || [])
    .filter((e) => e.role || e.organization)
    .map((e) => `- ${e.role}${e.organization ? ` at ${e.organization}` : ''}${e.period ? ` (${e.period})` : ''}${e.highlights ? `\n  ${e.highlights}` : ''}`)
    .join('\n');

  const eduLines = (cv.education || [])
    .filter((e) => e.degree || e.institution)
    .map((e) => `- ${e.degree}${e.institution ? `, ${e.institution}` : ''}${e.year ? ` (${e.year})` : ''}`)
    .join('\n');

  const body = [
    '[Write your cover letter here before sending — attach your downloaded StudiRad CV PDF if desired]',
    '',
    'Dear Hiring Team,',
    '',
    `I am writing to apply for the ${opportunity.title} position at ${opportunity.organisation}.`,
    '',
    '------------------------------------------------------------',
    `CANDIDATE CV SUMMARY — ${(cv.fullName || workProfile.fullName).toUpperCase()}`,
    `${cv.headline || workProfile.headline || workProfile.qualification}`,
    `Email: ${cv.email || workProfile.email}${cv.phone ? ` | Phone: ${cv.phone}` : ''}${cv.location ? ` | Location: ${cv.location}` : ''}`,
    '',
    ...(cv.summary ? ['PROFESSIONAL SUMMARY:', cv.summary, ''] : []),
    ...(expLines ? ['WORK EXPERIENCE:', expLines, ''] : []),
    ...(eduLines ? ['EDUCATION:', eduLines, ''] : []),
    ...(cv.certifications?.length ? [`CERTIFICATIONS: ${cv.certifications.join(', ')}`] : []),
    ...(cv.memberships?.length ? [`MEMBERSHIPS: ${cv.memberships.join(', ')}`] : []),
    ...(cv.skills?.length ? [`SKILLS: ${cv.skills.join(', ')}`] : []),
    ...(cv.interests?.length ? [`INTERESTS: ${cv.interests.join(', ')}`] : []),
    ...(cv.additionalInfo ? [`ADDITIONAL INFO: ${cv.additionalInfo}`] : []),
    '------------------------------------------------------------',
    'Sent via StudiRad Career Network',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  return `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildEmployerReachOutMailto(params: {
  candidate: WorkProfile;
  organizationName?: string;
  senderName?: string;
}): string {
  const { candidate, organizationName, senderName } = params;
  const subject = organizationName
    ? `Opportunity Inquiry from ${organizationName} via StudiRad`
    : 'Career Opportunity Inquiry via StudiRad';
  const body = [
    `Hello ${candidate.fullName},`,
    '',
    organizationName
      ? `We reviewed your availability profile (${candidate.headline || candidate.qualification}) on StudiRad on behalf of ${organizationName} and would like to discuss a potential opportunity with you.`
      : `We reviewed your availability profile (${candidate.headline || candidate.qualification}) on StudiRad and would like to connect regarding an opportunity.`,
    '',
    'Best regards,',
    senderName || organizationName || 'Hiring Team',
  ].join('\n');

  return `mailto:${encodeURIComponent(candidate.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
