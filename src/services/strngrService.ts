import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ageTierFromAgeGroup,
  isAgeGroupMatchCompatible,
  isGenderMatchCompatible,
  sanitizeHandle,
  STARTER_ROOMS,
} from '../lib/constants';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AdultPreferredAgeGroup,
  AgeGroup,
  AvatarColor,
  BlockedUser,
  ChatPreference,
  ChatRoom,
  CommunityStats,
  Conversation,
  Gender,
  MatchQueueEntry,
  PreferredAgeGroup,
  PreferredGender,
  ReportReason,
  RoomTopic,
  SafetyReport,
  UserPrivateInfo,
  UserProfile,
} from '../types/strngr';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

async function bumpCommunityStat(field: keyof Pick<CommunityStats, 'totalMembers' | 'totalConversations' | 'totalMessages' | 'totalRooms'>) {
  const statsRef = doc(db, 'stats', 'community');
  try {
    const snap = await getDoc(statsRef);
    if (!snap.exists()) {
      await setDoc(statsRef, {
        totalMembers: field === 'totalMembers' ? 1 : 0,
        totalConversations: field === 'totalConversations' ? 1 : 0,
        totalMessages: field === 'totalMessages' ? 1 : 0,
        totalRooms: field === 'totalRooms' ? 1 : 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(statsRef, {
        [field]: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Non-blocking stat bump so core chat never breaks if two users race creating stats
    console.warn('Community stat update skipped:', err);
  }
}

export async function fetchCommunityStats(): Promise<CommunityStats | null> {
  try {
    const snap = await getDoc(doc(db, 'stats', 'community'));
    if (!snap.exists()) return null;
    return snap.data() as CommunityStats;
  } catch {
    return null;
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfileWithVerification(params: {
  uid: string;
  email: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarColor: AvatarColor;
  interests: string[];
  birthYear: number;
  ageGroup: AgeGroup;
  chatPreference: ChatPreference;
}): Promise<UserProfile> {
  const cleanHandle = sanitizeHandle(params.handle) || `user_${params.uid.slice(0, 6)}`;
  const finalHandle = cleanHandle.length >= 3 ? cleanHandle : `strngr_${params.uid.slice(0, 4)}`;
  const cleanName = params.displayName.trim().slice(0, 32);
  const cleanBio = params.bio.trim().slice(0, 200);
  const cleanInterests = Array.from(new Set(params.interests.map((i) => i.trim().slice(0, 24)).filter(Boolean))).slice(0, 10);

  const profilePayload = {
    uid: params.uid,
    displayName: cleanName.length >= 2 ? cleanName : 'Member',
    handle: finalHandle,
    bio: cleanBio,
    avatarColor: params.avatarColor,
    interests: cleanInterests,
    ageGroup: params.ageGroup,
    ageVerified: true,
    chatPreference: params.chatPreference,
    allowTypingIndicator: true,
    strictModeration: true,
    allowGroupInvites: true,
    role: 'user' as const,
    isOnline: true,
    lastSeenAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const privatePayload = {
    uid: params.uid,
    email: params.email.trim().slice(0, 160),
    birthYear: params.birthYear,
    ageGroup: params.ageGroup,
    preferencesConfigured: false,
    termsAcceptedAt: serverTimestamp(),
    safetyAcceptedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', params.uid), profilePayload);
  batch.set(doc(db, 'users', params.uid, 'private', 'info'), privatePayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${params.uid}`);
  }

  await bumpCommunityStat('totalMembers');
  const created = await fetchUserProfile(params.uid);
  if (!created) throw new Error('Profile creation could not be verified.');
  return created;
}

export async function updateGenderPreferences(
  uid: string,
  gender: Gender,
  preferredGender: PreferredGender,
  preferredAgeGroup?: AdultPreferredAgeGroup
): Promise<void> {
  const path = `users/${uid}/private/info`;
  const payload: Record<string, unknown> = {
    gender,
    preferredGender,
    preferencesConfigured: true,
    updatedAt: serverTimestamp(),
  };
  if (preferredAgeGroup !== undefined) {
    payload.preferredAgeGroup = preferredAgeGroup;
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'handle'
      | 'bio'
      | 'avatarColor'
      | 'interests'
      | 'chatPreference'
      | 'allowTypingIndicator'
      | 'strictModeration'
      | 'allowGroupInvites'
      | 'isOnline'
    >
  >
): Promise<void> {
  const safeUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    const trimmed = updates.displayName.trim().slice(0, 32);
    if (trimmed.length >= 2) safeUpdates.displayName = trimmed;
  }
  if (updates.handle !== undefined) {
    const clean = sanitizeHandle(updates.handle);
    if (clean.length >= 3) safeUpdates.handle = clean;
  }
  if (updates.bio !== undefined) safeUpdates.bio = updates.bio.trim().slice(0, 200);
  if (updates.avatarColor !== undefined) safeUpdates.avatarColor = updates.avatarColor;
  if (updates.interests !== undefined) {
    safeUpdates.interests = Array.from(new Set(updates.interests.map((i) => i.trim().slice(0, 24)).filter(Boolean))).slice(0, 10);
  }
  if (updates.chatPreference !== undefined) safeUpdates.chatPreference = updates.chatPreference;
  if (updates.allowTypingIndicator !== undefined) safeUpdates.allowTypingIndicator = updates.allowTypingIndicator;
  if (updates.strictModeration !== undefined) safeUpdates.strictModeration = updates.strictModeration;
  if (updates.allowGroupInvites !== undefined) safeUpdates.allowGroupInvites = updates.allowGroupInvites;
  if (updates.isOnline !== undefined) {
    safeUpdates.isOnline = updates.isOnline;
    safeUpdates.lastSeenAt = serverTimestamp();
  }

  try {
    await updateDoc(doc(db, 'users', uid), safeUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function blockUserAccount(params: {
  blockerUid: string;
  blockedUid: string;
  blockedDisplayName: string;
  reason: string;
}): Promise<void> {
  if (params.blockerUid === params.blockedUid) return;
  const path = `users/${params.blockerUid}/blocks/${params.blockedUid}`;
  try {
    await setDoc(doc(db, 'users', params.blockerUid, 'blocks', params.blockedUid), {
      blockerUid: params.blockerUid,
      blockedUid: params.blockedUid,
      blockedDisplayName: params.blockedDisplayName.trim().slice(0, 40) || 'Member',
      reason: params.reason.trim().slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUserAccount(blockerUid: string, blockedUid: string): Promise<void> {
  const path = `users/${blockerUid}/blocks/${blockedUid}`;
  try {
    await deleteDoc(doc(db, 'users', blockerUid, 'blocks', blockedUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchBlockedUsers(uid: string): Promise<BlockedUser[]> {
  const path = `users/${uid}/blocks`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'blocks'), limit(100)));
    return snap.docs.map((d) => d.data() as BlockedUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitSafetyReport(params: {
  reporterUid: string;
  reportedUid: string;
  reportedName: string;
  contextType: 'conversation' | 'room';
  contextId: string;
  reason: ReportReason;
  details: string;
}): Promise<string> {
  const reportId = genId('rep');
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      reportedName: params.reportedName.trim().slice(0, 40) || 'Member',
      contextType: params.contextType,
      contextId: params.contextId,
      reason: params.reason,
      details: params.details.trim().slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserReports(uid: string, isAdminUser: boolean): Promise<SafetyReport[]> {
  const path = 'reports';
  try {
    const q = isAdminUser
      ? query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SafetyReport);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateReportStatus(reportId: string, status: SafetyReport['status']): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Real-Time Matchmaking (Isolated Teen vs Adult + Mutual Age & Gender Prefs) ----------
export interface MatchSearchParams {
  profile: UserProfile;
  mode: 'random' | 'interests';
  chatMode: 'text' | 'video';
  gender: Gender;
  preferredGender: PreferredGender;
  preferredAgeGroup: PreferredAgeGroup;
  initialCameraOn?: boolean;
  interests: string[];
  blockedUids: Set<string>;
  avoidUids?: Set<string>;
}

export interface QueueDiagnostics {
  waitingInSameMode: number;
  waitingInOtherMode: number;
  skippedCount: number;
  blockedByInterests: number;
  blockedByPrefs: number;
  compatibleCount: number;
}

export type MatchAttemptResult =
  | { status: 'matched'; conversationId: string; diagnostics: QueueDiagnostics }
  | { status: 'none'; diagnostics: QueueDiagnostics }
  | { status: 'error'; message: string; diagnostics: QueueDiagnostics };

function emptyDiagnostics(): QueueDiagnostics {
  return {
    waitingInSameMode: 0,
    waitingInOtherMode: 0,
    skippedCount: 0,
    blockedByInterests: 0,
    blockedByPrefs: 0,
    compatibleCount: 0,
  };
}

function safeDisplayName(raw: string): string {
  const cleaned = (raw || '').trim().slice(0, 32);
  return cleaned.length >= 2 ? cleaned : 'Member';
}

export function analyzeMatchQueue(
  candidatesRaw: MatchQueueEntry[],
  params: MatchSearchParams
): {
  diagnostics: QueueDiagnostics;
  eligible: { entry: MatchQueueEntry; overlap: string[] }[];
} {
  const {
    profile,
    mode,
    chatMode,
    gender,
    preferredGender,
    preferredAgeGroup,
    interests,
    blockedUids,
    avoidUids,
  } = params;

  const cleanInterests = Array.from(
    new Set(interests.map((i) => i.trim().slice(0, 24)).filter(Boolean))
  ).slice(0, 10);
  const lowerMine = new Set(cleanInterests.map((i) => i.toLowerCase()));

  const effectiveChatMode: 'text' | 'video' =
    chatMode === 'video' && profile.ageGroup !== '13-17' ? 'video' : 'text';
  const myTier = ageTierFromAgeGroup(profile.ageGroup);
  const myEffectivePrefAge: PreferredAgeGroup =
    myTier === 'teen' ? '13-17' : preferredAgeGroup;

  const diagnostics = emptyDiagnostics();
  const scored: { entry: MatchQueueEntry; overlap: string[] }[] = [];

  for (const entry of candidatesRaw) {
    if (!entry || entry.uid === profile.uid) continue;
    if (entry.status !== 'searching') continue;
    if (entry.ageTier !== myTier) continue;
    if (blockedUids.has(entry.uid)) continue;

    if (entry.chatMode !== effectiveChatMode) {
      diagnostics.waitingInOtherMode += 1;
      continue;
    }

    diagnostics.waitingInSameMode += 1;

    const theirGender: Gender = entry.gender || 'prefer_not_to_say';
    const theirPrefGender: PreferredGender = entry.preferredGender || 'all';
    const theirPrefAge: PreferredAgeGroup =
      entry.preferredAgeGroup || (entry.ageGroup === '13-17' ? '13-17' : 'all');

    const prefsMatch =
      isGenderMatchCompatible(gender, preferredGender, theirGender, theirPrefGender) &&
      isAgeGroupMatchCompatible(profile.ageGroup, myEffectivePrefAge, entry.ageGroup, theirPrefAge);

    if (!prefsMatch) {
      diagnostics.blockedByPrefs += 1;
      continue;
    }

    if (avoidUids && avoidUids.has(entry.uid)) {
      diagnostics.skippedCount += 1;
      continue;
    }

    const theirInterests = Array.isArray(entry.interests) ? entry.interests : [];
    const overlap = theirInterests.filter((tag) => lowerMine.has(tag.toLowerCase()));
    if (mode === 'interests' && cleanInterests.length > 0 && overlap.length === 0) {
      diagnostics.blockedByInterests += 1;
      continue;
    }

    scored.push({ entry, overlap });
  }

  scored.sort((a, b) => b.overlap.length - a.overlap.length);
  diagnostics.compatibleCount = scored.length;

  return { diagnostics, eligible: scored };
}

function describeBatchError(err: unknown): { isTransientRace: boolean; message: string } {
  const anyErr = err as { code?: string; message?: string } | null;
  const code = (anyErr?.code || '').toLowerCase();
  const rawMessage = anyErr?.message || String(err);

  if (code === 'aborted' || code === 'failed-precondition') {
    return { isTransientRace: true, message: rawMessage };
  }
  if (code === 'permission-denied' || rawMessage.toLowerCase().includes('permission')) {
    return {
      isTransientRace: false,
      message: 'Match could not be finalized by security rules. Please make sure both accounts have saved preferences and refreshed the page.',
    };
  }
  if (rawMessage.includes('Quota exceeded')) {
    return {
      isTransientRace: false,
      message: 'Daily database quota has been reached. Quota resets at midnight Pacific time.',
    };
  }
  return {
    isTransientRace: false,
    message: rawMessage || 'Unable to finalize match right now.',
  };
}

async function claimBestCandidate(
  candidatesRaw: MatchQueueEntry[],
  params: MatchSearchParams,
  onlyClaimHigherUid = false
): Promise<MatchAttemptResult> {
  const { profile, mode, chatMode, initialCameraOn = true } = params;
  const effectiveChatMode: 'text' | 'video' =
    chatMode === 'video' && profile.ageGroup !== '13-17' ? 'video' : 'text';

  const { diagnostics, eligible } = analyzeMatchQueue(candidatesRaw, params);
  if (eligible.length === 0) {
    return { status: 'none', diagnostics };
  }

  const attemptList = onlyClaimHigherUid
    ? eligible.filter(({ entry }) => entry.uid > profile.uid)
    : eligible;

  if (attemptList.length === 0) {
    return { status: 'none', diagnostics };
  }

  let lastFatalError: string | null = null;

  for (const { entry: chosen, overlap: shared } of attemptList) {
    const conversationId = genId('conv');
    const cleanShared = shared
      .map((tag) => tag.trim().slice(0, 24))
      .filter(Boolean)
      .slice(0, 10);

    const batch = writeBatch(db);

    batch.set(doc(db, 'conversations', conversationId), {
      id: conversationId,
      participantIds: [profile.uid, chosen.uid],
      p1Uid: profile.uid,
      p1Name: safeDisplayName(profile.displayName),
      p1Color: profile.avatarColor,
      p1CameraOn: Boolean(initialCameraOn),
      p2Uid: chosen.uid,
      p2Name: safeDisplayName(chosen.displayName),
      p2Color: chosen.avatarColor,
      p2CameraOn: true,
      ageGroup: profile.ageGroup,
      matchType: cleanShared.length > 0 ? 'interests' : mode,
      chatMode: effectiveChatMode,
      sharedInterests: cleanShared,
      status: 'active',
      endedByUid: '',
      typingUid: '',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'matchQueue', chosen.uid), {
      status: 'matched',
      conversationId,
      matchedWithUid: profile.uid,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      // Remove our own queue doc after the match pair commits cleanly
      await leaveMatchQueue(profile.uid);
      await bumpCommunityStat('totalConversations');
      return { status: 'matched', conversationId, diagnostics };
    } catch (err) {
      const info = describeBatchError(err);
      console.error('Matchmaking batch failed:', {
        candidateUid: chosen.uid,
        conversationId,
        code: (err as { code?: string })?.code,
        message: info.message,
        err,
      });
      if (!info.isTransientRace) {
        lastFatalError = info.message;
      }
    }
  }

  if (lastFatalError) {
    return { status: 'error', message: lastFatalError, diagnostics };
  }

  return { status: 'none', diagnostics };
}

export async function attemptMatchFromQueue(
  params: MatchSearchParams,
  options?: { candidates?: MatchQueueEntry[]; onlyClaimHigherUid?: boolean }
): Promise<MatchAttemptResult> {
  if (params.chatMode === 'video' && params.profile.ageGroup === '13-17') {
    return { status: 'none', diagnostics: emptyDiagnostics() };
  }

  let candidates = options?.candidates;
  if (!candidates) {
    const myTier = ageTierFromAgeGroup(params.profile.ageGroup);
    try {
      const q = query(
        collection(db, 'matchQueue'),
        where('ageTier', '==', myTier),
        where('status', '==', 'searching'),
        limit(50)
      );
      const snap = await getDocs(q);
      candidates = snap.docs.map((d) => d.data() as MatchQueueEntry);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'matchQueue');
    }
  }

  return claimBestCandidate(candidates, params, options?.onlyClaimHigherUid ?? false);
}

export async function joinQueueOrMatch(
  params: MatchSearchParams,
  options?: { isCancelled?: () => boolean }
): Promise<
  | { status: 'matched'; conversationId: string; diagnostics: QueueDiagnostics }
  | { status: 'searching'; diagnostics: QueueDiagnostics; matchError?: string }
> {
  const {
    profile,
    mode,
    chatMode,
    gender,
    preferredGender,
    preferredAgeGroup,
    interests,
  } = params;

  const cleanInterests = Array.from(
    new Set(interests.map((i) => i.trim().slice(0, 24)).filter(Boolean))
  ).slice(0, 10);

  // Enforce adult-only guard client-side as well as in Firestore security rules
  const effectiveChatMode: 'text' | 'video' =
    chatMode === 'video' && profile.ageGroup !== '13-17' ? 'video' : 'text';

  if (chatMode === 'video' && profile.ageGroup === '13-17') {
    throw new Error('Random stranger video chat is available only for verified adult accounts (18+).');
  }

  const myTier = ageTierFromAgeGroup(profile.ageGroup);
  const myEffectivePrefAge: PreferredAgeGroup =
    myTier === 'teen' ? '13-17' : preferredAgeGroup;

  // Persist user's latest private preferences before querying & joining queue
  await updateGenderPreferences(
    profile.uid,
    gender,
    preferredGender,
    myTier === 'adult' ? (preferredAgeGroup as AdultPreferredAgeGroup) : undefined
  );

  if (options?.isCancelled?.()) {
    return { status: 'searching', diagnostics: emptyDiagnostics() };
  }

  const normalizedParams: MatchSearchParams = {
    ...params,
    chatMode: effectiveChatMode,
    preferredAgeGroup: myEffectivePrefAge,
    interests: cleanInterests,
  };

  // First immediate match pass against everyone currently waiting in the same ageTier
  const attempt = await attemptMatchFromQueue(normalizedParams);
  if (attempt.status === 'matched') {
    return {
      status: 'matched',
      conversationId: attempt.conversationId,
      diagnostics: attempt.diagnostics,
    };
  }

  if (options?.isCancelled?.()) {
    return { status: 'searching', diagnostics: attempt.diagnostics };
  }

  // Enqueue ourselves with a fresh document in the same ageTier, chatMode, and private age/gender prefs
  const queueRef = doc(db, 'matchQueue', profile.uid);
  try {
    try {
      await deleteDoc(queueRef);
    } catch {
      // Safe no-op if no previous queue document exists
    }
    await setDoc(queueRef, {
      uid: profile.uid,
      displayName: safeDisplayName(profile.displayName),
      avatarColor: profile.avatarColor,
      ageGroup: profile.ageGroup,
      ageTier: myTier,
      preferredAgeGroup: myEffectivePrefAge,
      interests: cleanInterests,
      mode,
      chatMode: effectiveChatMode,
      gender,
      preferredGender,
      status: 'searching',
      conversationId: '',
      matchedWithUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matchQueue/${profile.uid}`);
  }

  return {
    status: 'searching',
    diagnostics: attempt.diagnostics,
    matchError: attempt.status === 'error' ? attempt.message : undefined,
  };
}

export async function setConversationCameraState(
  conversationId: string,
  isP1: boolean,
  cameraOn: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      [isP1 ? 'p1CameraOn' : 'p2CameraOn']: cameraOn,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if conversation already ended
  }
}

export async function leaveMatchQueue(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'matchQueue', uid));
  } catch {
    // Safe no-op if already removed
  }
}

export async function sendDirectMessage(params: {
  conversationId: string;
  senderUid: string;
  senderName: string;
  text: string;
  moderationStatus: 'clean' | 'flagged';
  moderationNote: string;
}): Promise<void> {
  const messageId = genId('msg');
  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', params.conversationId, 'messages', messageId), {
    id: messageId,
    conversationId: params.conversationId,
    senderUid: params.senderUid,
    senderName: params.senderName.slice(0, 32),
    text: params.text.slice(0, 1000),
    moderationStatus: params.moderationStatus,
    moderationNote: params.moderationNote.slice(0, 120),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', params.conversationId), {
    messageCount: increment(1),
    typingUid: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await bumpCommunityStat('totalMessages');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${params.conversationId}/messages/${messageId}`);
  }
}

export async function setConversationTyping(conversationId: string, typingUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      typingUid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore typing errors when conversation just ended
  }
}

export async function endConversation(conversationId: string, endedByUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      status: 'ended',
      endedByUid,
      typingUid: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

// ---------- Moderated Group Rooms (Age-Tiered) ----------
export async function fetchRoomsForUser(profile: UserProfile): Promise<ChatRoom[]> {
  const path = 'rooms';
  const tier = ageTierFromAgeGroup(profile.ageGroup);
  try {
    const q = query(
      collection(db, 'rooms'),
      where('ageTier', '==', tier),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatRoom);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createChatRoom(params: {
  profile: UserProfile;
  name: string;
  description: string;
  topic: RoomTopic;
}): Promise<ChatRoom> {
  const roomId = genId('room');
  const tier = ageTierFromAgeGroup(params.profile.ageGroup);
  const payload = {
    id: roomId,
    name: params.name.trim().slice(0, 48),
    description: params.description.trim().slice(0, 200),
    topic: params.topic,
    ageTier: tier,
    createdByUid: params.profile.uid,
    isLocked: false,
    messageCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomId), payload);
    await bumpCommunityStat('totalRooms');
    const snap = await getDoc(doc(db, 'rooms', roomId));
    return snap.data() as ChatRoom;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function initializeStarterRooms(profile: UserProfile): Promise<ChatRoom[]> {
  const tier = ageTierFromAgeGroup(profile.ageGroup);
  const created: ChatRoom[] = [];
  for (const starter of STARTER_ROOMS) {
    const roomId = `${tier}_${starter.topic}_${genId('s').slice(-6)}`;
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        id: roomId,
        name: starter.name,
        description: starter.description,
        topic: starter.topic,
        ageTier: tier,
        createdByUid: profile.uid,
        isLocked: false,
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await bumpCommunityStat('totalRooms');
      const snap = await getDoc(doc(db, 'rooms', roomId));
      if (snap.exists()) created.push(snap.data() as ChatRoom);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
    }
  }
  return created;
}

export async function sendRoomMessage(params: {
  roomId: string;
  senderUid: string;
  senderName: string;
  senderColor: AvatarColor;
  text: string;
  moderationStatus: 'clean' | 'flagged';
  moderationNote: string;
}): Promise<void> {
  const messageId = genId('rmsg');
  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', params.roomId, 'messages', messageId), {
    id: messageId,
    roomId: params.roomId,
    senderUid: params.senderUid,
    senderName: params.senderName.slice(0, 32),
    senderColor: params.senderColor,
    text: params.text.slice(0, 1000),
    moderationStatus: params.moderationStatus,
    moderationNote: params.moderationNote.slice(0, 120),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rooms', params.roomId), {
    messageCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await bumpCommunityStat('totalMessages');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${params.roomId}/messages/${messageId}`);
  }
}

export async function fetchRecentUserConversations(uid: string): Promise<Conversation[]> {
  try {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Conversation)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'conversations');
  }
}
