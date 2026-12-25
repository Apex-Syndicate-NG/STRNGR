import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Flag,
  Loader2,
  LogOut,
  Settings,
  Shield,
  Sliders,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  AVATAR_COLOR_OPTIONS,
  avatarGradientClass,
  CURATED_INTERESTS,
  formatShortDate,
  sanitizeHandle,
} from '../lib/constants';
import { formatReadableFirestoreError } from '../lib/firebase';
import {
  fetchRecentUserConversations,
  fetchUserPrivateInfo,
  fetchUserReports,
  unblockUserAccount,
  updateGenderPreferences,
  updateReportStatus,
  updateUserProfile,
} from '../services/strngrService';
import type {
  AdultPreferredAgeGroup,
  AvatarColor,
  ChatPreference,
  Conversation,
  Gender,
  PreferredGender,
  SafetyReport,
  UserPrivateInfo,
} from '../types/strngr';
import { GenderPreferenceSelector } from './GenderPreferenceSelector';

export type DashboardTab = 'profile' | 'preferences' | 'safety' | 'account';

interface DashboardViewProps {
  initialTab?: DashboardTab;
  tabRequestTick?: number;
}

export function DashboardView({ initialTab = 'profile', tabRequestTick = 0 }: DashboardViewProps) {
  const { user, profile, blockedUsers, isAdmin, logout, refreshProfile } = useAuth();
  const [tab, setTab] = useState<DashboardTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, tabRequestTick]);

  // Editable profile state
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [handle, setHandle] = useState(profile?.handle || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarColor, setAvatarColor] = useState<AvatarColor>(profile?.avatarColor || 'violet');
  const [interests, setInterests] = useState<string[]>(profile?.interests || []);

  // Preferences & safety toggles
  const [chatPreference, setChatPreference] = useState<ChatPreference>(profile?.chatPreference || 'both');
  const [allowTypingIndicator, setAllowTypingIndicator] = useState(profile?.allowTypingIndicator ?? true);
  const [strictModeration, setStrictModeration] = useState(profile?.strictModeration ?? true);
  const [allowGroupInvites, setAllowGroupInvites] = useState(profile?.allowGroupInvites ?? true);
  const [gender, setGender] = useState<Gender | null>(null);
  const [preferredGender, setPreferredGender] = useState<PreferredGender | null>(null);
  const [preferredAgeGroup, setPreferredAgeGroup] = useState<AdultPreferredAgeGroup | null>(null);

  // Loaded records
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [recentConvs, setRecentConvs] = useState<Conversation[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setBio(profile.bio);
    setAvatarColor(profile.avatarColor);
    setInterests(profile.interests);
    setChatPreference(profile.chatPreference);
    setAllowTypingIndicator(profile.allowTypingIndicator);
    setStrictModeration(profile.strictModeration);
    setAllowGroupInvites(profile.allowGroupInvites);
  }, [profile]);

  useEffect(() => {
    if (!user?.uid) return;
    fetchUserPrivateInfo(user.uid)
      .then((info) => {
        setPrivateInfo(info);
        if (info?.preferencesConfigured) {
          if (info.gender) setGender(info.gender);
          if (info.preferredGender) setPreferredGender(info.preferredGender);
          if (info.preferredAgeGroup && profile?.ageGroup !== '13-17') {
            setPreferredAgeGroup(info.preferredAgeGroup);
          }
        }
      })
      .catch(() => {});
    fetchUserReports(user.uid, isAdmin).then(setReports).catch(() => {});
    fetchRecentUserConversations(user.uid).then(setRecentConvs).catch(() => {});
  }, [user?.uid, isAdmin, tab, profile?.ageGroup]);

  if (!profile || !user) return null;

  const toggleInterest = (tag: string) => {
    setInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag);
      if (prev.length >= 10) return prev;
      return [...prev, tag];
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (displayName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Display name must be at least 2 characters.' });
      return;
    }
    const cleanHandle = sanitizeHandle(handle);
    if (cleanHandle.length < 3) {
      setFeedback({ type: 'error', text: 'Handle must be at least 3 letters, numbers, or underscores.' });
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(profile.uid, {
        displayName,
        handle: cleanHandle,
        bio,
        avatarColor,
        interests,
      });
      refreshProfile();
      setFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: formatReadableFirestoreError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreferences = async () => {
    setFeedback(null);
    setSaving(true);
    try {
      await updateUserProfile(profile.uid, {
        chatPreference,
        allowTypingIndicator,
        strictModeration,
        allowGroupInvites,
      });
      refreshProfile();
      setFeedback({ type: 'success', text: 'Chat & safety preferences saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: formatReadableFirestoreError(err) });
    } finally {
      setSaving(false);
    }
  };

  const isAdult = profile.ageGroup !== '13-17';

  const handleSaveGenderPreferences = async () => {
    setFeedback(null);
    if (!gender || !preferredGender || (isAdult && !preferredAgeGroup)) {
      setFeedback({
        type: 'error',
        text: isAdult
          ? 'Please select your gender, preferred gender, and preferred age group before saving.'
          : 'Please select your gender and preferred matching gender before saving.',
      });
      return;
    }
    setSaving(true);
    try {
      await updateGenderPreferences(
        profile.uid,
        gender,
        preferredGender,
        isAdult ? (preferredAgeGroup as AdultPreferredAgeGroup) : undefined
      );
      setPrivateInfo((prev) =>
        prev
          ? {
              ...prev,
              gender,
              preferredGender,
              preferredAgeGroup: isAdult ? (preferredAgeGroup as AdultPreferredAgeGroup) : undefined,
              preferencesConfigured: true,
            }
          : prev
      );
      setFeedback({ type: 'success', text: 'Matching preferences saved privately.' });
    } catch (err) {
      setFeedback({ type: 'error', text: formatReadableFirestoreError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (blockedUid: string) => {
    setFeedback(null);
    try {
      await unblockUserAccount(profile.uid, blockedUid);
      setFeedback({ type: 'success', text: 'User unblocked.' });
    } catch (err) {
      setFeedback({ type: 'error', text: formatReadableFirestoreError(err) });
    }
  };

  const handleResolveReport = async (reportId: string, nextStatus: SafetyReport['status']) => {
    try {
      await updateReportStatus(reportId, nextStatus);
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status: nextStatus } : r)));
      setFeedback({ type: 'success', text: `Report marked as ${nextStatus}.` });
    } catch (err) {
      setFeedback({ type: 'error', text: formatReadableFirestoreError(err) });
    }
  };

  const navItems: { id: DashboardTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'profile', label: 'Profile & Interests', icon: User },
    { id: 'preferences', label: 'Chat Preferences', icon: Sliders },
    { id: 'safety', label: 'Blocked & Safety', icon: Shield },
    { id: 'account', label: 'Account Settings', icon: Settings },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className={`h-14 w-14 rounded-2xl bg-gradient-to-br ${avatarGradientClass(
              profile.avatarColor
            )} flex items-center justify-center font-display text-xl font-bold text-white shrink-0`}
          >
            {profile.displayName[0]?.toUpperCase() || 'S'}
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{profile.displayName}</h1>
            <p className="text-sm text-slate-400">
              @{profile.handle} · Verified cohort {profile.ageGroup}
              {isAdmin ? ' · Moderator' : ''}
            </p>
          </div>
        </div>

        <button
          onClick={() => logout()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-sm text-slate-200 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mb-6 p-3.5 rounded-xl text-xs flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-cyan-500/10 border border-cyan-500/25 text-cyan-200'
              : 'bg-rose-500/10 border border-rose-500/25 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-cyan-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setFeedback(null);
                  setTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-violet-500/20 text-white border border-violet-400/40'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-cyan-300' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Panel */}
        <div className="lg:col-span-9 space-y-6">
          {/* PROFILE & INTERESTS TAB */}
          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="strngr-card rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Public profile & interests</h2>
                <p className="text-sm text-slate-400 mt-1">
                  This is the only information shown to conversation partners. Never include personal contact info.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-300">Avatar accent</p>
                <div className="flex flex-wrap gap-2.5">
                  {AVATAR_COLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvatarColor(opt.id)}
                      className={`h-9 w-9 rounded-full bg-gradient-to-br ${opt.bg} flex items-center justify-center transition-transform cursor-pointer ${
                        avatarColor === opt.id ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                      }`}
                      aria-label={`Choose ${opt.label}`}
                    >
                      {avatarColor === opt.id && <Check className="w-4 h-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Display name</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Handle</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={handle}
                    onChange={(e) => setHandle(sanitizeHandle(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white font-mono focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Bio</label>
                <textarea
                  rows={3}
                  maxLength={200}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white focus:outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-300">Interests</span>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">{interests.length}/10</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {CURATED_INTERESTS.map((tag) => {
                    const selected = interests.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleInterest(tag)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-violet-500/25 text-white border border-violet-400/60'
                            : 'bg-white/[0.03] text-slate-400 border border-white/10 hover:text-white'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Profile
                </button>
              </div>
            </form>
          )}

          {/* CHAT PREFERENCES TAB */}
          {tab === 'preferences' && (
            <div className="strngr-card rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Chat & privacy preferences</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Control how STRNGR matches you and how strict automated message filtering is.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">Default match mode</label>
                <select
                  value={chatPreference}
                  onChange={(e) => setChatPreference(e.target.value as ChatPreference)}
                  className="w-full sm:w-80 px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                >
                  <option value="both">Both random & shared interests</option>
                  <option value="interests">Prioritize shared interests</option>
                  <option value="random">Pure random matching</option>
                </select>
              </div>

              <div className="space-y-4 pt-2">
                <label className="flex items-start justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/10 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-white">Strict message moderation</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Hide flagged harassment automatically and enforce tighter outgoing safety checks.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={strictModeration}
                    onChange={(e) => setStrictModeration(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-cyan-400 shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/10 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-white">Typing indicators</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Share and display real-time typing status during active 1-on-1 conversations.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowTypingIndicator}
                    onChange={(e) => setAllowTypingIndicator(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-cyan-400 shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/10 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-white">Group room discovery</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Allow room suggestions matching your saved interests inside your age cohort.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowGroupInvites}
                    onChange={(e) => setAllowGroupInvites(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-cyan-400 shrink-0"
                  />
                </label>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleSavePreferences}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Preferences
                </button>
              </div>
            </div>
          )}

          {/* BLOCKED & SAFETY TAB */}
          {tab === 'safety' && (
            <div className="space-y-6">
              <div className="strngr-card rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">Blocked users</h2>
                    <p className="text-sm text-slate-400 mt-1">
                      Blocked members cannot match with you and their group room messages are hidden.
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {blockedUsers.length} blocked
                  </span>
                </div>

                {blockedUsers.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 border-t border-white/5">
                    You have not blocked anyone.
                  </p>
                ) : (
                  <div className="divide-y divide-white/5 border-t border-white/5">
                    {blockedUsers.map((entry) => (
                      <div key={entry.blockedUid} className="py-3.5 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">{entry.blockedDisplayName}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {entry.reason || 'Blocked'} · {formatShortDate(entry.createdAt)}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleUnblock(entry.blockedUid)}
                          className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer shrink-0"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="strngr-card rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">
                      {isAdmin ? 'Moderation reports queue' : 'Your submitted reports'}
                    </h2>
                    <p className="text-sm text-slate-400 mt-1">
                      {isAdmin
                        ? 'Admin view: review and resolve open safety reports.'
                        : 'Track the status of reports you have submitted.'}
                    </p>
                  </div>
                  <Flag className="w-5 h-5 text-violet-400 shrink-0" />
                </div>

                {reports.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 border-t border-white/5">
                    No reports recorded.
                  </p>
                ) : (
                  <div className="divide-y divide-white/5 border-t border-white/5">
                    {reports.map((rep) => (
                      <div key={rep.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-medium text-white">{rep.reportedName}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-300 capitalize">{rep.reason.replace('_', ' ')}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-xs text-cyan-300 capitalize">{rep.status}</span>
                          </div>
                          {rep.details && <p className="text-xs text-slate-400">{rep.details}</p>}
                          <p className="text-[11px] text-slate-500 font-mono">
                            {rep.contextType} · {formatShortDate(rep.createdAt)}
                          </p>
                        </div>

                        {isAdmin && rep.status !== 'resolved' && (
                          <div className="flex items-center gap-2 shrink-0">
                            {rep.status === 'open' && (
                              <button
                                onClick={() => handleResolveReport(rep.id, 'reviewing')}
                                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                              >
                                Mark Reviewing
                              </button>
                            )}
                            <button
                              onClick={() => handleResolveReport(rep.id, 'resolved')}
                              className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-xs text-cyan-200 cursor-pointer"
                            >
                              Resolve
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ACCOUNT SETTINGS TAB */}
          {tab === 'account' && (
            <div className="space-y-6">
              <div className="strngr-card rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">Private account record</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Stored inside an owner-only subcollection. Never shared with other members.
                  </p>
                </div>

                <div className="divide-y divide-white/5 border-t border-white/5 text-sm">
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Private email</span>
                    <span className="text-white font-mono text-xs truncate">
                      {privateInfo?.email || user.email || 'Hidden'}
                    </span>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Birth year (locked)</span>
                    <span className="text-white font-mono tabular-nums">
                      {privateInfo?.birthYear ?? '—'}
                    </span>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Age cohort</span>
                    <span className="text-cyan-300 font-medium">{profile.ageGroup}</span>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Member since</span>
                    <span className="text-slate-200 font-mono text-xs">
                      {formatShortDate(profile.createdAt)}
                    </span>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-slate-400">Sign-in providers</span>
                    <span className="text-slate-300 text-xs">
                      {user.providerData.map((p) => p.providerId).join(', ') || 'Authenticated'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="strngr-card rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">Matching preferences</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Choose your gender and who you want to be matched with. Saved privately and synced across sessions.
                  </p>
                </div>

                <GenderPreferenceSelector
                  gender={gender}
                  preferredGender={preferredGender}
                  onChangeGender={setGender}
                  onChangePreferredGender={setPreferredGender}
                  preferredAgeGroup={preferredAgeGroup}
                  onChangePreferredAgeGroup={setPreferredAgeGroup}
                  showAgeGroup={isAdult}
                  showRequiredHints
                />

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveGenderPreferences}
                    disabled={saving || !gender || !preferredGender || (isAdult && !preferredAgeGroup)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Matching Preferences
                  </button>
                </div>
              </div>

              <div className="strngr-card rounded-2xl p-6 sm:p-8 space-y-4">
                <h3 className="font-display text-lg font-bold text-white">Recent conversations</h3>
                {recentConvs.length === 0 ? (
                  <p className="text-sm text-slate-500">No conversations recorded yet.</p>
                ) : (
                  <div className="divide-y divide-white/5 border-t border-white/5">
                    {recentConvs.slice(0, 8).map((c) => {
                      const otherName = c.p1Uid === profile.uid ? c.p2Name : c.p1Name;
                      return (
                        <div key={c.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                          <div className="min-w-0">
                            <p className="text-white font-medium truncate">{otherName}</p>
                            <p className="text-xs text-slate-500">
                              {c.matchType === 'interests' ? 'Interest match' : 'Random match'} · {formatShortDate(c.createdAt)}
                            </p>
                          </div>
                          <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                            {c.messageCount} msgs · {c.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
