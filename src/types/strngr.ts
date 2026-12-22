import { Timestamp } from 'firebase/firestore';

export type AvatarColor = 'violet' | 'cyan' | 'indigo' | 'fuchsia' | 'sky' | 'slate';
export type AgeGroup = '13-17' | '18-24' | '25-34' | '35+';
export type AgeTier = 'teen' | 'adult';
export type ChatPreference = 'random' | 'interests' | 'both';
export type ChatMode = 'text' | 'video';
export type Gender = 'male' | 'female' | 'others' | 'prefer_not_to_say';
export type PreferredGender = 'male' | 'female' | 'others' | 'all';
export type AdultPreferredAgeGroup = '18-24' | '25-34' | '35+' | 'all';
export type PreferredAgeGroup = '13-17' | AdultPreferredAgeGroup;
export type UserRole = 'user' | 'moderator' | 'admin';
export type RoomTopic = 'general' | 'gaming' | 'music' | 'tech' | 'creative' | 'study' | 'movies' | 'late-night';
export type ReportReason =
  | 'harassment'
  | 'spam'
  | 'inappropriate'
  | 'minor_safety'
  | 'personal_info'
  | 'impersonation'
  | 'other';

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarColor: AvatarColor;
  interests: string[];
  ageGroup: AgeGroup;
  ageVerified: boolean;
  chatPreference: ChatPreference;
  allowTypingIndicator: boolean;
  strictModeration: boolean;
  allowGroupInvites: boolean;
  role: UserRole;
  isOnline: boolean;
  lastSeenAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  birthYear: number;
  ageGroup: AgeGroup;
  gender?: Gender;
  preferredGender?: PreferredGender;
  preferredAgeGroup?: AdultPreferredAgeGroup;
  preferencesConfigured?: boolean;
  termsAcceptedAt: Timestamp | null;
  safetyAcceptedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface BlockedUser {
  blockerUid: string;
  blockedUid: string;
  blockedDisplayName: string;
  reason: string;
  createdAt: Timestamp | null;
}

export interface MatchQueueEntry {
  uid: string;
  displayName: string;
  avatarColor: AvatarColor;
  ageGroup: AgeGroup;
  ageTier: AgeTier;
  preferredAgeGroup: PreferredAgeGroup;
  interests: string[];
  mode: 'random' | 'interests';
  chatMode: ChatMode;
  gender: Gender;
  preferredGender: PreferredGender;
  status: 'searching' | 'matched';
  conversationId: string;
  matchedWithUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  p1Uid: string;
  p1Name: string;
  p1Color: AvatarColor;
  p1CameraOn?: boolean;
  p2Uid: string;
  p2Name: string;
  p2Color: AvatarColor;
  p2CameraOn?: boolean;
  ageGroup: AgeGroup;
  matchType: 'random' | 'interests';
  chatMode?: ChatMode;
  sharedInterests: string[];
  status: 'active' | 'ended';
  endedByUid: string;
  typingUid: string;
  messageCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WebRTCSignal {
  id: string;
  conversationId: string;
  senderUid: string;
  recipientUid: string;
  type: 'offer' | 'answer' | 'ice' | 'restart';
  payload: string;
  createdAt: Timestamp | null;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  text: string;
  moderationStatus: 'clean' | 'flagged';
  moderationNote: string;
  createdAt: Timestamp | null;
  hasPendingWrites?: boolean;
}

export interface ChatRoom {
  id: string;
  name: string;
  description: string;
  topic: RoomTopic;
  ageTier: AgeTier;
  createdByUid: string;
  isLocked: boolean;
  messageCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderColor: AvatarColor;
  text: string;
  moderationStatus: 'clean' | 'flagged';
  moderationNote: string;
  createdAt: Timestamp | null;
}

export interface SafetyReport {
  id: string;
  reporterUid: string;
  reportedUid: string;
  reportedName: string;
  contextType: 'conversation' | 'room';
  contextId: string;
  reason: ReportReason;
  details: string;
  status: 'open' | 'reviewing' | 'resolved';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CommunityStats {
  totalMembers: number;
  totalConversations: number;
  totalMessages: number;
  totalRooms: number;
  updatedAt: Timestamp | null;
}

export type AppView = 'landing' | 'chat' | 'rooms' | 'dashboard';
