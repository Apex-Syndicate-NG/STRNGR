import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  Compass,
  Flag,
  Loader2,
  Send,
  ShieldCheck,
  SkipForward,
  Square,
  Users,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { avatarGradientClass, CURATED_INTERESTS, formatShortTime } from '../lib/constants';
import { db, formatReadableFirestoreError, handleFirestoreError, OperationType } from '../lib/firebase';
import { moderateOutgoingMessage, shouldHideMessage } from '../lib/moderation';
import {
  blockUserAccount,
  endConversation,
  joinQueueOrMatch,
  leaveMatchQueue,
  sendDirectMessage,
  setConversationTyping,
} from '../services/strngrService';
import type { Conversation, DirectMessage, MatchQueueEntry } from '../types/strngr';
import { BrandLogo } from './BrandLogo';
import { ReportModal } from './ReportModal';

type ChatPhase = 'idle' | 'searching' | 'connecting' | 'connected' | 'ended';

interface ChatWorkspaceProps {
  onOpenRooms: () => void;
}

export function ChatWorkspace({ onOpenRooms }: ChatWorkspaceProps) {
  const { profile, blockedUidSet } = useAuth();
  const [phase, setPhase] = useState<ChatPhase>('idle');
  const [matchMode, setMatchMode] = useState<'random' | 'interests'>(
    profile?.chatPreference === 'interests' ? 'interests' : 'random'
  );
  const [selectedInterests, setSelectedInterests] = useState<string[]>(profile?.interests || []);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [lastPartnerUid, setLastPartnerUid] = useState<string | undefined>(undefined);
  const [searchElapsed, setSearchElapsed] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastMsgMetaRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingWriteRef = useRef<number>(0);

  useEffect(() => {
    if (profile?.interests && selectedInterests.length === 0 && phase === 'idle') {
      setSelectedInterests(profile.interests);
    }
  }, [profile?.interests, phase]);

  // Real-time search elapsed timer while waiting in Firestore queue
  useEffect(() => {
    if (phase !== 'searching') {
      setSearchElapsed(0);
      return;
    }
    const timer = window.setInterval(() => {
      setSearchElapsed((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Listen to own matchQueue entry while searching so incoming match transitions immediately
  useEffect(() => {
    if (!profile?.uid || phase !== 'searching') return;
    const queuePath = `matchQueue/${profile.uid}`;
    const unsub = onSnapshot(
      doc(db, 'matchQueue', profile.uid),
      (snap) => {
        if (!snap.exists()) return;
        const entry = snap.data() as MatchQueueEntry;
        if (entry.status === 'matched' && entry.conversationId) {
          setPhase('connecting');
          setActiveConvId(entry.conversationId);
          leaveMatchQueue(profile.uid);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, queuePath);
      }
    );
    return unsub;
  }, [profile?.uid, phase]);

  // Listen to active conversation document (status, typing indicator, metadata)
  useEffect(() => {
    if (!activeConvId) {
      setConversation(null);
      return;
    }
    const convPath = `conversations/${activeConvId}`;
    const unsub = onSnapshot(
      doc(db, 'conversations', activeConvId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Conversation;
        setConversation(data);
        if (data.status === 'ended') {
          setPhase('ended');
        } else {
          setPhase((prev) => (prev === 'connecting' || prev === 'searching' ? 'connected' : prev));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, convPath);
      }
    );
    return unsub;
  }, [activeConvId]);

  // Listen to live messages in the active conversation
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const msgsPath = `conversations/${activeConvId}/messages`;
    const q = query(collection(db, 'conversations', activeConvId, 'messages'), orderBy('createdAt', 'asc'), limit(150));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as DirectMessage));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgsPath);
      }
    );
    return unsub;
  }, [activeConvId]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?.typingUid]);

  // Clean up queue entry on unmount
  useEffect(() => {
    const uid = profile?.uid;
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (uid) {
        leaveMatchQueue(uid);
      }
    };
  }, [profile?.uid]);

  const partner = useMemo(() => {
    if (!conversation || !profile) return null;
    if (conversation.p1Uid === profile.uid) {
      return {
        uid: conversation.p2Uid,
        name: conversation.p2Name,
        color: conversation.p2Color,
      };
    }
    return {
      uid: conversation.p1Uid,
      name: conversation.p1Name,
      color: conversation.p1Color,
    };
  }, [conversation, profile]);

  const partnerIsTyping = Boolean(
    conversation &&
      partner &&
      conversation.status === 'active' &&
      conversation.typingUid === partner.uid &&
      profile?.allowTypingIndicator
  );

  const toggleInterest = (tag: string) => {
    setSelectedInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag);
      if (prev.length >= 10) return prev;
      return [...prev, tag];
    });
  };

  const startSearching = useCallback(
    async (avoidUid?: string) => {
      if (!profile) return;
      setNotice(null);
      setMessages([]);
      setConversation(null);
      setActiveConvId(null);
      setPhase('searching');

      try {
        const res = await joinQueueOrMatch({
          profile,
          mode: matchMode,
          interests: selectedInterests,
          blockedUids: blockedUidSet,
          avoidUid,
        });
        if (res.status === 'matched') {
          setPhase('connecting');
          setActiveConvId(res.conversationId);
        }
      } catch (err) {
        setPhase('idle');
        setNotice({ type: 'error', text: formatReadableFirestoreError(err) });
      }
    },
    [profile, matchMode, selectedInterests, blockedUidSet]
  );

  const cancelSearch = async () => {
    if (!profile) return;
    await leaveMatchQueue(profile.uid);
    setPhase('idle');
    setNotice(null);
  };

  const handleEndConversation = async () => {
    if (!activeConvId || !profile || conversation?.status === 'ended') {
      setPhase('ended');
      return;
    }
    try {
      await endConversation(activeConvId, profile.uid);
      setPhase('ended');
      setNotice({ type: 'info', text: 'You ended the conversation.' });
    } catch (err) {
      setNotice({ type: 'error', text: formatReadableFirestoreError(err) });
    }
  };

  const handleNextConversation = async () => {
    const prevPartnerUid = partner?.uid;
    if (activeConvId && profile && conversation?.status === 'active') {
      try {
        await endConversation(activeConvId, profile.uid);
      } catch {
        // Proceed to next match cleanly
      }
    }
    setLastPartnerUid(prevPartnerUid);
    await startSearching(prevPartnerUid);
  };

  const handleQuickBlock = async () => {
    if (!profile || !partner) return;
    try {
      await blockUserAccount({
        blockerUid: profile.uid,
        blockedUid: partner.uid,
        blockedDisplayName: partner.name,
        reason: 'Blocked during chat session',
      });
      if (activeConvId && conversation?.status === 'active') {
        await endConversation(activeConvId, profile.uid);
      }
      setPhase('ended');
      setNotice({
        type: 'info',
        text: `${partner.name} has been blocked and removed from future matchmaking.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: formatReadableFirestoreError(err) });
    }
  };

  const handleTypingChange = (value: string) => {
    setDraft(value);
    if (!profile?.allowTypingIndicator || !activeConvId || conversation?.status !== 'active') return;

    const now = Date.now();
    if (value.trim().length > 0 && now - lastTypingWriteRef.current > 1800) {
      lastTypingWriteRef.current = now;
      setConversationTyping(activeConvId, profile.uid);
    }

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      if (activeConvId && conversation?.status === 'active') {
        setConversationTyping(activeConvId, '');
      }
    }, 2400);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activeConvId || conversation?.status !== 'active' || sending) return;
    setNotice(null);

    const mod = moderateOutgoingMessage(draft, {
      strictModeration: profile.strictModeration,
      lastMessageText: lastMsgMetaRef.current.text,
      lastMessageAtMs: lastMsgMetaRef.current.at,
    });

    if (!mod.allowed) {
      setNotice({ type: 'warning', text: mod.blockedReason || 'Message blocked by moderation.' });
      return;
    }

    setSending(true);
    try {
      await sendDirectMessage({
        conversationId: activeConvId,
        senderUid: profile.uid,
        senderName: profile.displayName,
        text: mod.sanitizedText,
        moderationStatus: mod.status,
        moderationNote: mod.note,
      });
      lastMsgMetaRef.current = { text: mod.sanitizedText, at: Date.now() };
      setDraft('');
      if (mod.status === 'flagged' && mod.note) {
        setNotice({ type: 'warning', text: `Safety note: ${mod.note}` });
      }
    } catch (err) {
      setNotice({ type: 'error', text: formatReadableFirestoreError(err) });
    } finally {
      setSending(false);
    }
  };

  if (!profile) return null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <AnimatePresence mode="wait">
        {/* ---------- IDLE: Match Setup ---------- */}
        {phase === 'idle' && (
          <motion.div
            key="idle"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.28 }}
            className="strngr-card rounded-2xl p-6 sm:p-10"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Start a live conversation
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  Matched exclusively with real members in your verified age cohort ({profile.ageGroup}).
                </p>
              </div>
              <button
                onClick={onOpenRooms}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-sm text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-4 h-4 text-cyan-300" />
                Join Group Rooms
              </button>
            </div>

            {notice && (
              <div className="mt-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{notice.text}</span>
              </div>
            )}

            {/* Mode Segmented Control */}
            <div className="mt-7">
              <p className="text-xs font-medium text-slate-300 mb-2.5">Matching mode</p>
              <div className="inline-flex p-1 rounded-xl bg-[#0a0b18] border border-violet-300/15">
                <button
                  type="button"
                  onClick={() => setMatchMode('random')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    matchMode === 'random'
                      ? 'bg-violet-600/30 text-white border border-violet-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Random match
                </button>
                <button
                  type="button"
                  onClick={() => setMatchMode('interests')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    matchMode === 'interests'
                      ? 'bg-cyan-500/20 text-white border border-cyan-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Shared interests
                </button>
              </div>
            </div>

            {/* Interests Selection */}
            <div className="mt-6">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-medium text-slate-300">
                  {matchMode === 'interests'
                    ? 'Pick topics you want to match on'
                    : 'Optional interests (used to highlight common ground)'}
                </span>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {selectedInterests.length}/10
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {CURATED_INTERESTS.map((tag) => {
                  const active = selectedInterests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-violet-500/25 text-white border border-violet-400/60'
                          : 'bg-white/[0.03] text-slate-400 border border-white/10 hover:text-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Automated moderation · No contact info or location shared</span>
              </div>

              <button
                type="button"
                onClick={() => startSearching(lastPartnerUid)}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl strngr-gradient-btn text-white font-display font-semibold text-sm sm:text-base transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4" />
                Find Someone Now
              </button>
            </div>
          </motion.div>
        )}

        {/* ---------- SEARCHING / CONNECTING ---------- */}
        {(phase === 'searching' || phase === 'connecting') && (
          <motion.div
            key="searching"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="strngr-card rounded-2xl p-10 sm:p-16 text-center relative overflow-hidden"
          >
            {/* Subtle animated orbital rings */}
            <div className="relative w-32 h-32 mx-auto mb-8 flex items-center justify-center">
              <motion.div
                animate={{ scale: [1, 1.35, 1], opacity: [0.35, 0.08, 0.35] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 rounded-full border border-violet-400/50"
              />
              <motion.div
                animate={{ scale: [1, 1.6, 1], opacity: [0.22, 0.02, 0.22] }}
                transition={{ duration: 2.2, delay: 0.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 rounded-full border border-cyan-400/40"
              />
              <BrandLogo size="xl" />
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {phase === 'connecting' ? 'Connecting you now...' : 'Looking for someone in your cohort'}
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
              {phase === 'connecting'
                ? 'Opening a private real-time Firestore channel.'
                : `Live matchmaking active for age group ${profile.ageGroup} · Waiting ${searchElapsed}s`}
            </p>

            {phase === 'searching' && selectedInterests.length > 0 && (
              <p className="mt-4 text-xs text-slate-500">
                Mode: {matchMode === 'interests' ? 'Shared interests' : 'Random'} · {selectedInterests.slice(0, 5).join(' · ')}
              </p>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              {phase === 'searching' && (
                <>
                  <button
                    onClick={cancelSearch}
                    className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Stop Searching
                  </button>
                  <button
                    onClick={onOpenRooms}
                    className="px-5 py-2.5 rounded-xl border border-violet-300/20 hover:border-cyan-400/45 text-cyan-300 text-sm font-medium transition-colors cursor-pointer"
                  >
                    Visit Group Rooms While Waiting
                  </button>
                </>
              )}
              {phase === 'connecting' && (
                <span className="inline-flex items-center gap-2 text-sm text-cyan-300">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Syncing session...
                </span>
              )}
            </div>

            {phase === 'searching' && searchElapsed >= 12 && (
              <p className="mt-6 text-xs text-slate-500 max-w-md mx-auto">
                STRNGR never simulates strangers with bots. Open a second browser account in the same age cohort ({profile.ageGroup}) to test live pairing, or explore moderated group rooms.
              </p>
            )}
          </motion.div>
        )}

        {/* ---------- CONNECTED / ENDED: Live Chat Window ---------- */}
        {(phase === 'connected' || phase === 'ended') && conversation && partner && (
          <motion.div
            key="connected"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="strngr-card rounded-2xl overflow-hidden flex flex-col h-[calc(100vh-8.5rem)] min-h-[500px] max-h-[820px]"
          >
            {/* Chat Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-violet-300/10 bg-[#0b0c1c] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`h-10 w-10 rounded-xl bg-gradient-to-br ${avatarGradientClass(
                    partner.color
                  )} flex items-center justify-center font-display font-bold text-white shrink-0`}
                >
                  {partner.name[0]?.toUpperCase() || 'S'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-semibold text-white truncate">{partner.name}</h2>
                    {conversation.status === 'active' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 shrink-0">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                        Connected
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 shrink-0">Ended</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    Cohort {conversation.ageGroup}
                    {conversation.sharedInterests.length > 0
                      ? ` · Shared: ${conversation.sharedInterests.slice(0, 3).join(', ')}`
                      : ` · ${conversation.matchType === 'interests' ? 'Interest match' : 'Random match'}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  title="Report user"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Report</span>
                </button>
                <button
                  onClick={handleQuickBlock}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  title="Block user"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Block</span>
                </button>
                {conversation.status === 'active' && (
                  <button
                    onClick={handleEndConversation}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    End
                  </button>
                )}
                <button
                  onClick={handleNextConversation}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg strngr-gradient-btn text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Next
                </button>
              </div>
            </div>

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
              <div className="text-center text-xs text-slate-500 pb-2">
                You are connected with {partner.name}. Personal contact details are automatically redacted.
              </div>

              {messages.map((msg) => {
                const isMine = msg.senderUid === profile.uid;
                const hidden = !isMine && shouldHideMessage(msg.text, msg.moderationStatus, profile.strictModeration);
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                        isMine
                          ? 'bg-gradient-to-br from-violet-600/90 to-indigo-600/90 text-white rounded-br-md'
                          : 'bg-[#14162c] border border-violet-300/12 text-slate-100 rounded-bl-md'
                      }`}
                    >
                      {hidden ? (
                        <span className="italic text-slate-400">
                          Message hidden by your strict moderation preference.
                        </span>
                      ) : (
                        msg.text
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums px-1">
                      <span>{isMine ? 'You' : msg.senderName}</span>
                      <span>·</span>
                      <span>{formatShortTime(msg.createdAt)}</span>
                      {msg.moderationStatus === 'flagged' && (
                        <>
                          <span>·</span>
                          <span className="text-amber-400 font-sans">Moderated</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {partnerIsTyping && (
                <div className="flex items-center gap-2 text-xs text-cyan-300/90 pl-1">
                  <span>{partner.name} is typing</span>
                  <motion.span
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1, repeat: Infinity }}
                  >
                    ...
                  </motion.span>
                </div>
              )}

              {conversation.status === 'ended' && (
                <div className="my-4 p-4 rounded-xl bg-white/[0.03] border border-white/10 text-center space-y-3">
                  <p className="text-sm text-slate-300">
                    {conversation.endedByUid === profile.uid
                      ? 'You ended this conversation.'
                      : `${partner.name} disconnected from this conversation.`}
                  </p>
                  <button
                    onClick={handleNextConversation}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                    Start Next Conversation
                  </button>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Inline moderation / status notice */}
            {notice && (
              <div
                className={`mx-4 sm:mx-6 mb-2 px-3.5 py-2 rounded-xl text-xs flex items-center gap-2 ${
                  notice.type === 'error'
                    ? 'bg-rose-500/10 border border-rose-500/25 text-rose-200'
                    : notice.type === 'warning'
                    ? 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                    : 'bg-cyan-500/10 border border-cyan-500/25 text-cyan-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{notice.text}</span>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-violet-300/10 bg-[#0b0c1c] flex items-center gap-2.5"
            >
              <input
                type="text"
                maxLength={1000}
                disabled={conversation.status !== 'active' || sending}
                value={draft}
                onChange={(e) => handleTypingChange(e.target.value)}
                placeholder={
                  conversation.status === 'active'
                    ? 'Write a message...'
                    : 'Conversation ended — click Next to meet someone new'
                }
                className="flex-1 px-4 py-3 rounded-xl bg-[#080812] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={conversation.status !== 'active' || sending || !draft.trim()}
                className="inline-flex items-center justify-center h-11 w-11 rounded-xl strngr-gradient-btn text-white transition-all disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="Send message"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {partner && activeConvId && (
        <ReportModal
          open={reportOpen}
          reporterUid={profile.uid}
          reportedUid={partner.uid}
          reportedName={partner.name}
          contextType="conversation"
          contextId={activeConvId}
          onClose={() => setReportOpen(false)}
          onReportedAndBlocked={async () => {
            if (conversation?.status === 'active') {
              await endConversation(activeConvId, profile.uid);
            }
            setPhase('ended');
          }}
        />
      )}
    </div>
  );
}
