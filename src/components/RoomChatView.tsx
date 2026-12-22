import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Flag,
  Hash,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import {
  ageTierFromAgeGroup,
  avatarGradientClass,
  formatShortTime,
  ROOM_TOPICS,
} from '../lib/constants';
import { db, formatReadableFirestoreError, handleFirestoreError, OperationType } from '../lib/firebase';
import { moderateOutgoingMessage, shouldHideMessage } from '../lib/moderation';
import { createChatRoom, initializeStarterRooms, sendRoomMessage } from '../services/strngrService';
import type { ChatRoom, RoomMessage, RoomTopic } from '../types/strngr';
import { ReportModal } from './ReportModal';

export function RoomChatView() {
  const { profile, blockedUidSet } = useAuth();
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [topicFilter, setTopicFilter] = useState<'all' | RoomTopic>('all');
  const [activeRoom, setActiveRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTopic, setNewTopic] = useState<RoomTopic>('general');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ uid: string; name: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastMsgMetaRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const tier = profile ? ageTierFromAgeGroup(profile.ageGroup) : 'adult';

  // Live rooms query scoped strictly to user's ageTier
  useEffect(() => {
    if (!profile) return;
    setLoadingRooms(true);
    const q = query(collection(db, 'rooms'), where('ageTier', '==', tier), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ChatRoom)
          .sort((a, b) => (b.messageCount || 0) - (a.messageCount || 0));
        setRooms(list);
        setLoadingRooms(false);
      },
      (error) => {
        setLoadingRooms(false);
        handleFirestoreError(error, OperationType.LIST, 'rooms');
      }
    );
    return unsub;
  }, [profile?.uid, tier]);

  // Live messages inside active room
  useEffect(() => {
    if (!activeRoom) {
      setMessages([]);
      return;
    }
    const msgsPath = `rooms/${activeRoom.id}/messages`;
    const q = query(
      collection(db, 'rooms', activeRoom.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as RoomMessage));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgsPath);
      }
    );
    return unsub;
  }, [activeRoom?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const filteredRooms = useMemo(() => {
    if (topicFilter === 'all') return rooms;
    return rooms.filter((r) => r.topic === topicFilter);
  }, [rooms, topicFilter]);

  const handleSeedStarterRooms = async () => {
    if (!profile || seeding) return;
    setSeeding(true);
    setNotice('');
    try {
      await initializeStarterRooms(profile);
    } catch (err) {
      setNotice(formatReadableFirestoreError(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (newName.trim().length < 3) {
      setNotice('Room name must be at least 3 characters.');
      return;
    }
    if (newDesc.trim().length < 10) {
      setNotice('Room description must be at least 10 characters.');
      return;
    }
    setCreatingRoom(true);
    setNotice('');
    try {
      const created = await createChatRoom({
        profile,
        name: newName,
        description: newDesc,
        topic: newTopic,
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setActiveRoom(created);
    } catch (err) {
      setNotice(formatReadableFirestoreError(err));
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activeRoom || sending || activeRoom.isLocked) return;
    setNotice('');

    const mod = moderateOutgoingMessage(draft, {
      strictModeration: profile.strictModeration,
      lastMessageText: lastMsgMetaRef.current.text,
      lastMessageAtMs: lastMsgMetaRef.current.at,
    });
    if (!mod.allowed) {
      setNotice(mod.blockedReason || 'Message blocked by moderation.');
      return;
    }

    setSending(true);
    try {
      await sendRoomMessage({
        roomId: activeRoom.id,
        senderUid: profile.uid,
        senderName: profile.displayName,
        senderColor: profile.avatarColor,
        text: mod.sanitizedText,
        moderationStatus: mod.status,
        moderationNote: mod.note,
      });
      lastMsgMetaRef.current = { text: mod.sanitizedText, at: Date.now() };
      setDraft('');
      if (mod.status === 'flagged' && mod.note) {
        setNotice(`Safety note: ${mod.note}`);
      }
    } catch (err) {
      setNotice(formatReadableFirestoreError(err));
    } finally {
      setSending(false);
    }
  };

  if (!profile) return null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {!activeRoom ? (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Moderated group rooms
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Showing {tier === 'teen' ? 'Teen cohort (13–17)' : 'Adult cohort (18+)'} rooms strictly isolated at the database layer.
              </p>
            </div>
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Room
            </button>
          </div>

          {/* Topic Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setTopicFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                topicFilter === 'all'
                  ? 'bg-violet-500/25 text-white border border-violet-400/50'
                  : 'bg-white/[0.03] text-slate-400 border border-white/10 hover:text-white'
              }`}
            >
              All Topics
            </button>
            {ROOM_TOPICS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTopicFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  topicFilter === t.id
                    ? 'bg-violet-500/25 text-white border border-violet-400/50'
                    : 'bg-white/[0.03] text-slate-400 border border-white/10 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {notice && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Room Cards */}
          {loadingRooms ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="strngr-card rounded-2xl p-6 h-36 animate-pulse" />
              ))}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="strngr-card rounded-2xl p-10 text-center space-y-4">
              <Users className="w-10 h-10 text-violet-400/70 mx-auto" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">No rooms in this view yet</h2>
                <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
                  {rooms.length === 0
                    ? `Initialize curated starter rooms for the ${tier === 'teen' ? '13–17' : '18+'} community or create your own topic room.`
                    : 'Try another topic filter or create a new room.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {rooms.length === 0 && (
                  <button
                    onClick={handleSeedStarterRooms}
                    disabled={seeding}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {seeding && <Loader2 className="w-4 h-4 animate-spin" />}
                    Create Starter Rooms
                  </button>
                )}
                <button
                  onClick={() => setCreateOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium cursor-pointer"
                >
                  Create Custom Room
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRooms.map((room) => (
                <button
                  key={room.id}
                  onClick={() => {
                    setNotice('');
                    setActiveRoom(room);
                  }}
                  className="text-left strngr-card strngr-glow-border rounded-2xl p-6 transition-all flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-xs text-cyan-300 font-medium capitalize">
                        <Hash className="w-3.5 h-3.5" />
                        {room.topic.replace('-', ' ')}
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {room.messageCount} messages
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white">{room.name}</h2>
                    <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{room.description}</p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-slate-500">
                    <span>{room.ageTier === 'teen' ? 'Teen tier (13–17)' : 'Adult tier (18+)'}</span>
                    <span className="text-violet-300 font-medium">Enter room →</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ---------- ACTIVE ROOM CHAT ---------- */
        <div className="strngr-card rounded-2xl overflow-hidden flex flex-col h-[calc(100vh-8.5rem)] min-h-[500px] max-h-[820px]">
          <div className="px-4 sm:px-6 py-4 border-b border-violet-300/10 bg-[#0b0c1c] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setActiveRoom(null)}
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer shrink-0"
                aria-label="Back to rooms"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-white truncate">{activeRoom.name}</h2>
                <p className="text-xs text-slate-400 truncate">
                  {activeRoom.topic.replace('-', ' ')} · {activeRoom.ageTier === 'teen' ? 'Teen tier (13–17)' : 'Adult tier (18+)'}
                </p>
              </div>
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-cyan-300 shrink-0">
              <ShieldCheck className="w-4 h-4" />
              Moderated
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
            {messages.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No messages in this room yet. Start the conversation respectfully.
              </div>
            ) : (
              messages
                .filter((msg) => !blockedUidSet.has(msg.senderUid))
                .map((msg) => {
                  const isMine = msg.senderUid === profile.uid;
                  const hidden = !isMine && shouldHideMessage(msg.text, msg.moderationStatus, profile.strictModeration);
                  return (
                    <div key={msg.id} className={`flex items-start gap-3 ${isMine ? 'flex-row-reverse' : ''}`}>
                      <div
                        className={`h-8 w-8 rounded-lg bg-gradient-to-br ${avatarGradientClass(
                          msg.senderColor
                        )} flex items-center justify-center text-xs font-bold text-white shrink-0`}
                      >
                        {msg.senderName[0]?.toUpperCase() || 'M'}
                      </div>
                      <div className={`max-w-[78%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                            isMine
                              ? 'bg-gradient-to-br from-violet-600/90 to-indigo-600/90 text-white rounded-tr-md'
                              : 'bg-[#14162c] border border-violet-300/12 text-slate-100 rounded-tl-md'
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
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 px-1">
                          <span>{isMine ? 'You' : msg.senderName}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{formatShortTime(msg.createdAt)}</span>
                          {!isMine && (
                            <>
                              <span>·</span>
                              <button
                                onClick={() => setReportTarget({ uid: msg.senderUid, name: msg.senderName })}
                                className="inline-flex items-center gap-1 hover:text-rose-300 transition-colors cursor-pointer"
                              >
                                <Flag className="w-3 h-3" />
                                Report
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
            )}
            <div ref={messagesEndRef} />
          </div>

          {notice && (
            <div className="mx-4 sm:mx-6 mb-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <form
            onSubmit={handleSendMessage}
            className="p-3 sm:p-4 border-t border-violet-300/10 bg-[#0b0c1c] flex items-center gap-2.5"
          >
            <input
              type="text"
              maxLength={1000}
              disabled={sending || activeRoom.isLocked}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message #${activeRoom.name}...`}
              className="flex-1 px-4 py-3 rounded-xl bg-[#080812] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim() || activeRoom.isLocked}
              className="inline-flex items-center justify-center h-11 w-11 rounded-xl strngr-gradient-btn text-white disabled:opacity-40 cursor-pointer shrink-0"
              aria-label="Send room message"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      )}

      {/* Create Room Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md strngr-card rounded-2xl p-6 sm:p-7 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setCreateOpen(false)}
              className="absolute top-4 right-4 h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="font-display text-xl font-bold text-white mb-1">Create moderated room</h2>
            <p className="text-xs text-slate-400 mb-5">
              Visible only to members in your {tier === 'teen' ? 'Teen (13–17)' : 'Adult (18+)'} age tier.
            </p>

            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Room name</label>
                <input
                  type="text"
                  maxLength={48}
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Indie Game Club"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Topic</label>
                <select
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value as RoomTopic)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white focus:outline-none focus:border-cyan-400/60"
                >
                  {ROOM_TOPICS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Description</label>
                <textarea
                  rows={3}
                  maxLength={200}
                  required
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Set expectations for what this room talks about..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0b18] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingRoom}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {creatingRoom && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportTarget && activeRoom && (
        <ReportModal
          open={true}
          reporterUid={profile.uid}
          reportedUid={reportTarget.uid}
          reportedName={reportTarget.name}
          contextType="room"
          contextId={activeRoom.id}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}
