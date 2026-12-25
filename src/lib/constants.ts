import type {
  AdultPreferredAgeGroup,
  AgeGroup,
  AgeTier,
  AvatarColor,
  Gender,
  PreferredAgeGroup,
  PreferredGender,
  ReportReason,
  RoomTopic,
} from '../types/strngr';

export const GENDER_OPTIONS: { id: Gender; label: string }[] = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'others', label: 'Others' },
  { id: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const PREFERRED_GENDER_OPTIONS: { id: PreferredGender; label: string; desc: string }[] = [
  { id: 'male', label: 'Male', desc: 'Match with members who selected Male' },
  { id: 'female', label: 'Female', desc: 'Match with members who selected Female' },
  { id: 'others', label: 'Others', desc: 'Match with members who selected Others' },
  { id: 'all', label: 'All', desc: 'Open to matching with any eligible gender' },
];

export const ADULT_PREFERRED_AGE_OPTIONS: { id: AdultPreferredAgeGroup; label: string; desc: string }[] = [
  { id: '18-24', label: '18–24', desc: 'Match with verified adults aged 18 to 24' },
  { id: '25-34', label: '25–34', desc: 'Match with verified adults aged 25 to 34' },
  { id: '35+', label: '35+', desc: 'Match with verified adults aged 35 and older' },
  { id: 'all', label: 'All (18+)', desc: 'Open to all verified adult age groups (18+)' },
];

export function isGenderMatchCompatible(
  myGender: Gender,
  myPreferred: PreferredGender,
  theirGender: Gender,
  theirPreferred: PreferredGender
): boolean {
  const iAcceptThem = myPreferred === 'all' || myPreferred === theirGender;
  const theyAcceptMe = theirPreferred === 'all' || theirPreferred === myGender;
  return iAcceptThem && theyAcceptMe;
}

export function isAgeGroupMatchCompatible(
  myAgeGroup: AgeGroup,
  myPreferredAge: PreferredAgeGroup,
  theirAgeGroup: AgeGroup,
  theirPreferredAge: PreferredAgeGroup
): boolean {
  if (myAgeGroup === '13-17' || theirAgeGroup === '13-17') {
    return (
      myAgeGroup === '13-17' &&
      theirAgeGroup === '13-17' &&
      myPreferredAge === '13-17' &&
      theirPreferredAge === '13-17'
    );
  }
  const iAcceptThem = myPreferredAge === 'all' || myPreferredAge === theirAgeGroup;
  const theyAcceptMe = theirPreferredAge === 'all' || theirPreferredAge === myAgeGroup;
  return iAcceptThem && theyAcceptMe;
}

export function formatGenderLabel(val: Gender | PreferredGender): string {
  if (val === 'male') return 'Male';
  if (val === 'female') return 'Female';
  if (val === 'others') return 'Others';
  if (val === 'all') return 'All';
  return 'Prefer not to say';
}

export function formatAgeGroupPreferenceLabel(val: PreferredAgeGroup): string {
  if (val === '13-17') return '13–17';
  if (val === '18-24') return '18–24';
  if (val === '25-34') return '25–34';
  if (val === '35+') return '35+';
  return 'All (18+)';
}

export const STRNGR_LOGO_PATH = '/assets/aistudio/Neon_Gradient_Chat_Bubbles_09bf86a8.png';
export const APEX_HELPER_LOGO_PATH = '/assets/aistudio/Futuristic_APEX_AI_Assistant_Logo_54962e2d.png';
export const HERO_IMAGE_PATH = '/src/assets/images/strngr_hero_atmosphere_1797968005779.jpg';
export const SAFETY_IMAGE_PATH = '/src/assets/images/strngr_safety_prism_1797968006164.jpg';

export const CURATED_INTERESTS: string[] = [
  'Music',
  'Gaming',
  'Technology',
  'Design',
  'Movies',
  'Books',
  'Travel',
  'Photography',
  'Startups',
  'Fitness',
  'Philosophy',
  'Anime',
  'Cooking',
  'Science',
  'Art',
  'Podcasts',
  'Languages',
  'Coding',
  'Sports',
  'Mindfulness',
];

export const AVATAR_COLOR_OPTIONS: { id: AvatarColor; label: string; bg: string; ring: string }[] = [
  { id: 'violet', label: 'Violet', bg: 'from-violet-500 to-purple-700', ring: 'ring-violet-400/50' },
  { id: 'cyan', label: 'Cyan', bg: 'from-cyan-400 to-blue-600', ring: 'ring-cyan-400/50' },
  { id: 'indigo', label: 'Indigo', bg: 'from-indigo-400 to-violet-700', ring: 'ring-indigo-400/50' },
  { id: 'fuchsia', label: 'Fuchsia', bg: 'from-fuchsia-500 to-violet-700', ring: 'ring-fuchsia-400/50' },
  { id: 'sky', label: 'Sky', bg: 'from-sky-400 to-indigo-600', ring: 'ring-sky-400/50' },
  { id: 'slate', label: 'Obsidian', bg: 'from-slate-500 to-slate-800', ring: 'ring-slate-400/40' },
];

export const ROOM_TOPICS: { id: RoomTopic; label: string; description: string }[] = [
  { id: 'general', label: 'General', description: 'Open everyday conversations' },
  { id: 'gaming', label: 'Gaming', description: 'Co-op, indie games, and reviews' },
  { id: 'music', label: 'Music', description: 'Albums, playlists, and live shows' },
  { id: 'tech', label: 'Tech', description: 'Software, gadgets, and ideas' },
  { id: 'creative', label: 'Creative', description: 'Art, writing, and design critique' },
  { id: 'study', label: 'Study', description: 'Focus check-ins and learning tips' },
  { id: 'movies', label: 'Movies', description: 'Cinema, series, and recommendations' },
  { id: 'late-night', label: 'Late Night', description: 'Calm thoughts after dark' },
];

export const REPORT_REASONS: { id: ReportReason; label: string; desc: string }[] = [
  { id: 'harassment', label: 'Harassment or bullying', desc: 'Insults, threats, or targeted hostility' },
  { id: 'spam', label: 'Spam or scam', desc: 'Repeated junk messages, bots, or suspicious links' },
  { id: 'inappropriate', label: 'Inappropriate content', desc: 'Explicit or offensive messages' },
  { id: 'minor_safety', label: 'Age or safety concern', desc: 'Suspected misrepresentation of age group or unsafe behavior' },
  { id: 'personal_info', label: 'Sharing personal info', desc: 'Soliciting or posting phone numbers, addresses, or handles' },
  { id: 'impersonation', label: 'Impersonation', desc: 'Pretending to be another person or STRNGR staff' },
  { id: 'other', label: 'Other safety issue', desc: 'Something else that violates community standards' },
];

export const STARTER_ROOMS: { name: string; description: string; topic: RoomTopic }[] = [
  {
    name: 'First Impressions',
    description: 'Welcome lounge for introductions, light icebreakers, and meeting thoughtful new people.',
    topic: 'general',
  },
  {
    name: 'Soundcheck & Playlists',
    description: 'Share the track stuck in your head today and trade underrated album recommendations.',
    topic: 'music',
  },
  {
    name: 'Builders & Tinkerers',
    description: 'Talk side projects, creative coding, hardware curiosities, and design craft.',
    topic: 'tech',
  },
  {
    name: 'After Hours',
    description: 'A calm, moderated late-night table for reflective stories and friendly check-ins.',
    topic: 'late-night',
  },
];

export function avatarGradientClass(color: AvatarColor): string {
  const found = AVATAR_COLOR_OPTIONS.find((item) => item.id === color);
  return found ? found.bg : 'from-violet-500 to-purple-700';
}

export function ageGroupFromBirthYear(birthYear: number): { valid: boolean; ageGroup: AgeGroup | null; age: number; message?: string } {
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > currentYear) {
    return { valid: false, ageGroup: null, age: 0, message: 'Please enter a valid 4-digit birth year.' };
  }
  const age = currentYear - birthYear;
  if (age < 13) {
    return {
      valid: false,
      ageGroup: null,
      age,
      message: 'STRNGR requires members to be at least 13 years old to participate.',
    };
  }
  if (age <= 17) return { valid: true, ageGroup: '13-17', age };
  if (age <= 24) return { valid: true, ageGroup: '18-24', age };
  if (age <= 34) return { valid: true, ageGroup: '25-34', age };
  return { valid: true, ageGroup: '35+', age };
}

export function ageTierFromAgeGroup(ageGroup: AgeGroup): AgeTier {
  return ageGroup === '13-17' ? 'teen' : 'adult';
}

export function formatShortTime(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  const date = ts.toDate();
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatShortDate(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Recent';
  return ts.toDate().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function sanitizeHandle(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
}
