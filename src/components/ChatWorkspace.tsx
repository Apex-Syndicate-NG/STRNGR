import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  Camera,
  CameraOff,
  Check,
  CheckCheck,
  Compass,
  Flag,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  SkipForward,
  Square,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import {
  ageTierFromAgeGroup,
  avatarGradientClass,
  CURATED_INTERESTS,
  formatAgeGroupPreferenceLabel,
  formatGenderLabel,
  formatShortTime,
} from '../lib/constants';
import { db, formatReadableFirestoreError, handleFirestoreError, OperationType } from '../lib/firebase';
import { moderateOutgoingMessage, shouldHideMessage } from '../lib/moderation';
import {
  type PeerConnectionStatus,
  startWebRTCSession,
  stopMediaStream,
  type VideoSessionHandle,
} from '../lib/webrtc';
import {
  attemptMatchFromQueue,
  blockUserAccount,
  endConversation,
  fetchUserPrivateInfo,
  joinQueueOrMatch,
  leaveMatchQueue,
  type MatchSearchParams,
  type QueueDiagnostics,
  sendDirectMessage,
  setConversationCameraState,
  setConversationTyping,
} from '../services/strngrService';
import type {
  AdultPreferredAgeGroup,
  ChatMode,
  Conversation,
  DirectMessage,
  Gender,
  MatchQueueEntry,
  PreferredAgeGroup,
  PreferredGender,
} from '../types/strngr';
import { BrandLogo } from './BrandLogo';
import { GenderPreferenceSelector } from './GenderPreferenceSelector';
import { MediaPermissionGate } from './MediaPermissionGate';
import { ReportModal } from './ReportModal';

type ChatPhase = 'idle' | 'searching' | 'connecting' | 'connected' | 'ended';

interface ChatWorkspaceProps {
  onOpenRooms: () => void;
}

export function ChatWorkspace({ onOpenRooms }: ChatWorkspaceProps) {
  const { profile, blockedUidSet } = useAuth();
  const isAdult = Boolean(profile && profile.ageGroup !== '13-17');

  const [chatMode, setChatMode] = useState<ChatMode>(isAdult ? 'video' : 'text');
  const [phase, setPhase] = useState<ChatPhase>('idle');
  const [matchMode, setMatchMode] = useState<'random' | 'interests'>(
    profile?.chatPreference === 'interests' ? 'interests' : 'random'
  );
  const [gender, setGender] = useState<Gender | null>(null);
  const [preferredGender, setPreferredGender] = useState<PreferredGender | null>(null);
  const [preferredAgeGroup, setPreferredAgeGroup] = useState<AdultPreferredAgeGroup | null>(null);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(profile?.interests || []);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [recentPartnerUids, setRecentPartnerUids] = useState<Set<string>>(() => new Set());
  const [searchElapsed, setSearchElapsed] = useState(0);
  const [queueReady, setQueueReady] = useState(false);
  const [queueDiagnostics, setQueueDiagnostics] = useState<QueueDiagnostics | null>(null);

  // WebRTC & local media state
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [inCallMicActive, setInCallMicActive] = useState(false);
  const [peerStatus, setPeerStatus] = useState<PeerConnectionStatus>('idle');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const rtcHandleRef = useRef<VideoSessionHandle | null>(null);
  const videoStageRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastMsgMetaRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingWriteRef = useRef<number>(0);
  const matchingInFlightRef = useRef<boolean>(false);
  const activeSearchParamsRef = useRef<MatchSearchParams | null>(null);
  const searchGenRef = useRef<number>(0);

  // Enforce adult-only lock if profile loads after initial render
  useEffect(() => {
    if (profile && profile.ageGroup === '13-17' && chatMode === 'video') {
      setChatMode('text');
      if (localStreamRef.current) {
        stopMediaStream(localStreamRef.current);
        localStreamRef.current = null;
        setLocalStream(null);
      }
    }
  }, [profile?.ageGroup, chatMode]);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    if (profile?.interests && selectedInterests.length === 0 && phase === 'idle') {
      setSelectedInterests(profile.interests);
    }
  }, [profile?.interests, phase]);

  // Load saved private matching preferences ONLY when explicitly configured by the user
  useEffect(() => {
    if (!profile?.uid) return;
    let active = true;

    fetchUserPrivateInfo(profile.uid)
      .then((info) => {
        if (!active || !info || !info.preferencesConfigured) return;
        if (info.gender) setGender(info.gender);
        if (info.preferredGender) setPreferredGender(info.preferredGender);
        if (info.preferredAgeGroup && profile.ageGroup !== '13-17') {
          setPreferredAgeGroup(info.preferredAgeGroup);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [profile?.uid, profile?.ageGroup]);

  // Synchronously attach streams whenever video/audio DOM nodes mount (immune to AnimatePresence timing)
  const syncLocalVideoElement = useCallback((el: HTMLVideoElement | null, stream: MediaStream | null) => {
    if (!el) return;
    el.muted = true;
    el.playsInline = true;
    if (stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, []);

  const syncRemoteMediaElements = useCallback(
    (stream: MediaStream | null, muted: boolean) => {
      const videoEl = remoteVideoRef.current;
      if (videoEl) {
        videoEl.muted = true; // Audio plays via dedicated <audio> element so video never gets autoplay-blocked
        videoEl.playsInline = true;
        if (stream) {
          if (videoEl.srcObject !== stream) {
            videoEl.srcObject = stream;
          }
          videoEl.play().catch(() => {});
        } else {
          videoEl.srcObject = null;
        }
      }

      const audioEl = remoteAudioRef.current;
      if (audioEl) {
        audioEl.muted = muted;
        if (stream && stream.getAudioTracks().length > 0) {
          if (audioEl.srcObject !== stream) {
            audioEl.srcObject = stream;
          }
          if (!muted) {
            audioEl
              .play()
              .then(() => setAudioBlocked(false))
              .catch(() => setAudioBlocked(true));
          }
        } else {
          audioEl.srcObject = null;
        }
      }
    },
    []
  );

  const attachLocalVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      localVideoRef.current = el;
      syncLocalVideoElement(el, localStreamRef.current);
    },
    [syncLocalVideoElement]
  );

  const attachRemoteVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      remoteVideoRef.current = el;
      syncRemoteMediaElements(remoteStreamRef.current, speakerMuted);
    },
    [syncRemoteMediaElements, speakerMuted]
  );

  const attachRemoteAudio = useCallback(
    (el: HTMLAudioElement | null) => {
      remoteAudioRef.current = el;
      syncRemoteMediaElements(remoteStreamRef.current, speakerMuted);
    },
    [syncRemoteMediaElements, speakerMuted]
  );

  useEffect(() => {
    remoteStreamRef.current = remoteStream;
    syncRemoteMediaElements(remoteStream, speakerMuted);
  }, [remoteStream, speakerMuted, phase, conversation?.id, syncRemoteMediaElements]);

  useEffect(() => {
    syncLocalVideoElement(localVideoRef.current, localStream);
  }, [localStream, phase, conversation?.id, syncLocalVideoElement]);

  // Live microphone activity indicator during active video calls so users know their mic is live
  useEffect(() => {
    if (phase !== 'connected' || !localStream || !micEnabled || conversation?.chatMode !== 'video') {
      setInCallMicActive(false);
      return;
    }
    const audioTracks = localStream.getAudioTracks();
    if (audioTracks.length === 0) {
      setInCallMicActive(false);
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let ctx: AudioContext | null = null;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastCheck = 0;

      const tick = (ts: number) => {
        if (cancelled) return;
        if (ts - lastCheck > 120) {
          lastCheck = ts;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          setInCallMicActive(avg > 6);
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    } catch {
      // Ignore if AudioContext is unavailable
    }

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ctx) ctx.close().catch(() => {});
      setInCallMicActive(false);
    };
  }, [phase, localStream, micEnabled, conversation?.chatMode]);

  // Fullscreen change listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Search elapsed timer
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

  // Cleanly tear down active WebRTC session
  const closeRtcSession = useCallback(() => {
    if (rtcHandleRef.current) {
      rtcHandleRef.current.close();
      rtcHandleRef.current = null;
    }
    setRemoteStream(null);
    setPeerStatus('idle');
  }, []);

  // Listen to own matchQueue doc AND actively watch searching candidates once queueReady is true
  useEffect(() => {
    if (!profile?.uid || phase !== 'searching' || !queueReady) return;
    const queuePath = `matchQueue/${profile.uid}`;
    const myTier = ageTierFromAgeGroup(profile.ageGroup);

    let cancelled = false;

    const runClaim = async (candidates?: MatchQueueEntry[], onlyClaimHigherUid = false) => {
      const searchParams = activeSearchParamsRef.current;
      if (!searchParams || cancelled || matchingInFlightRef.current) return;
      matchingInFlightRef.current = true;
      try {
        const res = await attemptMatchFromQueue(searchParams, {
          candidates,
          onlyClaimHigherUid,
        });
        if (cancelled) return;
        setQueueDiagnostics(res.diagnostics);
        if (res.status === 'matched') {
          setQueueReady(false);
          setPhase('connecting');
          setActiveConvId(res.conversationId);
        } else if (res.status === 'error') {
          setNotice({ type: 'error', text: res.message });
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Match queue check failed:', err);
          setNotice({ type: 'error', text: formatReadableFirestoreError(err) });
        }
      } finally {
        matchingInFlightRef.current = false;
      }
    };

    const unsubSelf = onSnapshot(
      doc(db, 'matchQueue', profile.uid),
      (snap) => {
        if (!snap.exists() || cancelled) return;
        const entry = snap.data() as MatchQueueEntry;
        if (entry.status === 'matched' && entry.conversationId) {
          cancelled = true;
          setQueueReady(false);
          setPhase('connecting');
          setActiveConvId(entry.conversationId);
          leaveMatchQueue(profile.uid);
        }
      },
      (error) => {
        console.error('Own queue listener error:', error);
        setNotice({ type: 'error', text: formatReadableFirestoreError(error) });
        handleFirestoreError(error, OperationType.GET, queuePath);
      }
    );

    const queueQuery = query(
      collection(db, 'matchQueue'),
      where('ageTier', '==', myTier),
      where('status', '==', 'searching'),
      limit(50)
    );

    const unsubPool = onSnapshot(
      queueQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MatchQueueEntry);
        runClaim(list, true);
      },
      (error) => {
        console.error('Match pool listener error:', error);
        setNotice({ type: 'error', text: formatReadableFirestoreError(error) });
      }
    );

    // Quick initial fallback + periodic polling prevents simultaneous-enqueue deadlocks
    const firstRetry = window.setTimeout(() => {
      runClaim(undefined, false);
    }, 1500);

    const retryTimer = window.setInterval(() => {
      runClaim(undefined, false);
    }, 2500);

    return () => {
      cancelled = true;
      unsubSelf();
      unsubPool();
      window.clearTimeout(firstRetry);
      window.clearInterval(retryTimer);
    };
  }, [profile?.uid, profile?.ageGroup, phase, queueReady]);

  // Listen to active conversation document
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
          closeRtcSession();
        } else {
          setPhase((prev) => (prev === 'connecting' || prev === 'searching' ? 'connected' : prev));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, convPath);
      }
    );
    return unsub;
  }, [activeConvId, closeRtcSession]);

  // Listen to live messages with real Firestore delivery metadata (hasPendingWrites)
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const msgsPath = `conversations/${activeConvId}/messages`;
    const q = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            ...(d.data() as DirectMessage),
            hasPendingWrites: d.metadata.hasPendingWrites,
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgsPath);
      }
    );
    return unsub;
  }, [activeConvId]);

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

  const isP1 = Boolean(conversation && profile && conversation.p1Uid === profile.uid);
  const partnerCameraOn = conversation
    ? isP1
      ? conversation.p2CameraOn ?? true
      : conversation.p1CameraOn ?? true
    : true;

  const isVideoSession = Boolean(
    isAdult && (conversation?.chatMode === 'video' || (chatMode === 'video' && !conversation))
  );

  // Start WebRTC signaling strictly once matched in an active 18+ video conversation
  useEffect(() => {
    if (
      !profile ||
      !conversation ||
      !partner ||
      conversation.status !== 'active' ||
      conversation.chatMode !== 'video' ||
      !isAdult ||
      !localStream
    ) {
      return;
    }
    if (rtcHandleRef.current) return;

    const handle = startWebRTCSession({
      conversationId: conversation.id,
      myUid: profile.uid,
      partnerUid: partner.uid,
      isOfferer: conversation.p1Uid === profile.uid,
      localStream,
      onRemoteStream: (stream) => {
        setRemoteStream(stream);
      },
      onStatusChange: (status) => {
        setPeerStatus(status);
        if (status === 'failed') {
          setNotice({
            type: 'warning',
            text: 'Direct video connection could not be established. You can continue texting or click Next.',
          });
        }
      },
      onError: (msg) => {
        setNotice({ type: 'error', text: msg });
      },
    });

    rtcHandleRef.current = handle;

    return () => {
      closeRtcSession();
    };
  }, [
    profile?.uid,
    conversation?.id,
    conversation?.status,
    conversation?.chatMode,
    conversation?.p1Uid,
    partner?.uid,
    isAdult,
    localStream,
    closeRtcSession,
  ]);

  // Auto-scroll chat messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?.typingUid]);

  // Clean up queue, RTC, and ALL camera/mic tracks when leaving ChatWorkspace
  useEffect(() => {
    const uid = profile?.uid;
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (rtcHandleRef.current) {
        rtcHandleRef.current.close();
        rtcHandleRef.current = null;
      }
      if (localStreamRef.current) {
        stopMediaStream(localStreamRef.current);
        localStreamRef.current = null;
      }
      if (uid) {
        leaveMatchQueue(uid);
      }
    };
  }, [profile?.uid]);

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

  const handleToggleCamera = () => {
    const next = !cameraEnabled;
    setCameraEnabled(next);
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    if (activeConvId && conversation?.status === 'active' && profile) {
      setConversationCameraState(activeConvId, conversation.p1Uid === profile.uid, next);
    }
  };

  const handleToggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
  };

  const handleToggleSpeaker = () => {
    const next = !speakerMuted;
    setSpeakerMuted(next);
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      audioEl.muted = next;
      if (!next && remoteStreamRef.current) {
        audioEl
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    }
  };

  const handleEnableSound = () => {
    setSpeakerMuted(false);
    setAudioBlocked(false);
    const audioEl = remoteAudioRef.current;
    if (audioEl && remoteStreamRef.current) {
      audioEl.muted = false;
      if (audioEl.srcObject !== remoteStreamRef.current) {
        audioEl.srcObject = remoteStreamRef.current;
      }
      audioEl.play().catch(() => setAudioBlocked(true));
    }
  };

  const handleRetryVideo = () => {
    setNotice(null);
    rtcHandleRef.current?.restartIce();
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && videoStageRef.current) {
        await videoStageRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in some embedded contexts
    }
  };

  const handleSwitchMode = (nextMode: ChatMode) => {
    if (nextMode === 'video' && !isAdult) return;
    setNotice(null);
    setChatMode(nextMode);
    if (nextMode === 'text' && localStreamRef.current) {
      stopMediaStream(localStreamRef.current);
      localStreamRef.current = null;
      setLocalStream(null);
    }
  };

  const missingPreferences = useMemo(() => {
    const missing: string[] = [];
    if (!gender) missing.push('your gender');
    if (!preferredGender) missing.push('preferred gender');
    if (isAdult && !preferredAgeGroup) missing.push('preferred age group');
    return missing;
  }, [gender, preferredGender, isAdult, preferredAgeGroup]);

  const effectivePreferredAgeGroup: PreferredAgeGroup | null = isAdult
    ? preferredAgeGroup
    : '13-17';

  const startSearching = useCallback(
    async (
      customAvoidUids?: Set<string>,
      overrides?: { matchMode?: 'random' | 'interests'; chatMode?: ChatMode }
    ) => {
      if (!profile) return;
      const effectiveMatchMode = overrides?.matchMode ?? matchMode;
      const requestedChatMode = overrides?.chatMode ?? chatMode;
      const nextChatMode: ChatMode = isAdult ? requestedChatMode : 'text';

      if (!gender || !preferredGender || (isAdult && !preferredAgeGroup)) {
        setNotice({
          type: 'warning',
          text: 'Please select your gender, preferred matching gender, and preferred age group before starting.',
        });
        return;
      }
      if (nextChatMode === 'video') {
        if (!isAdult) {
          setNotice({
            type: 'error',
            text: 'Random stranger video chat is available exclusively for verified adult accounts (18+).',
          });
          return;
        }
        if (!localStreamRef.current) {
          setNotice({
            type: 'warning',
            text: 'Please allow camera and microphone access above before starting a video chat.',
          });
          return;
        }
      }

      const myGen = ++searchGenRef.current;
      const params: MatchSearchParams = {
        profile,
        mode: effectiveMatchMode,
        chatMode: nextChatMode,
        gender,
        preferredGender,
        preferredAgeGroup: isAdult ? (preferredAgeGroup as AdultPreferredAgeGroup) : '13-17',
        initialCameraOn: cameraEnabled,
        interests: selectedInterests,
        blockedUids: blockedUidSet,
        avoidUids: customAvoidUids ?? recentPartnerUids,
      };
      activeSearchParamsRef.current = params;

      closeRtcSession();
      setNotice(null);
      setMessages([]);
      setConversation(null);
      setActiveConvId(null);
      setQueueReady(false);
      setQueueDiagnostics(null);
      setPhase('searching');

      try {
        const res = await joinQueueOrMatch(params, {
          isCancelled: () => searchGenRef.current !== myGen,
        });
        if (searchGenRef.current !== myGen) return;

        setQueueDiagnostics(res.diagnostics);
        if (res.status === 'matched') {
          setQueueReady(false);
          setPhase('connecting');
          setActiveConvId(res.conversationId);
        } else {
          if (res.matchError) {
            setNotice({ type: 'error', text: res.matchError });
          }
          setQueueReady(true);
        }
      } catch (err) {
        if (searchGenRef.current !== myGen) return;
        activeSearchParamsRef.current = null;
        setQueueReady(false);
        setPhase('idle');
        setNotice({ type: 'error', text: formatReadableFirestoreError(err) });
      }
    },
    [
      profile,
      chatMode,
      isAdult,
      matchMode,
      gender,
      preferredGender,
      preferredAgeGroup,
      cameraEnabled,
      selectedInterests,
      blockedUidSet,
      recentPartnerUids,
      closeRtcSession,
    ]
  );

  const cancelSearch = async () => {
    searchGenRef.current += 1;
    setQueueReady(false);
    activeSearchParamsRef.current = null;
    if (!profile) return;
    await leaveMatchQueue(profile.uid);
    setQueueDiagnostics(null);
    setPhase('idle');
    setNotice(null);
  };

  const rememberPartnerUid = (uid?: string) => {
    if (!uid) return;
    setRecentPartnerUids((prev) => {
      const next = new Set(prev);
      next.add(uid);
      return next;
    });
  };

  const handleEndConversation = async () => {
    const prevPartnerUid = partner?.uid;
    closeRtcSession();
    rememberPartnerUid(prevPartnerUid);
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

  const handleExitToLobby = async () => {
    rememberPartnerUid(partner?.uid);
    closeRtcSession();
    if (activeConvId && profile && conversation?.status === 'active') {
      try {
        await endConversation(activeConvId, profile.uid);
      } catch {
        // Ignore if already ended
      }
    }
    setActiveConvId(null);
    setConversation(null);
    setMessages([]);
    setNotice(null);
    setPhase('idle');
  };

  const handleNextConversation = async () => {
    const prevPartnerUid = partner?.uid;
    closeRtcSession();
    if (activeConvId && profile && conversation?.status === 'active') {
      try {
        await endConversation(activeConvId, profile.uid);
      } catch {
        // Proceed to next match cleanly
      }
    }
    const nextAvoid = new Set(recentPartnerUids);
    if (prevPartnerUid) nextAvoid.add(prevPartnerUid);
    setRecentPartnerUids(nextAvoid);
    await startSearching(nextAvoid);
  };

  const handleResetSkipsAndSearch = async () => {
    const empty = new Set<string>();
    setRecentPartnerUids(empty);
    await startSearching(empty);
  };

  const handleQuickBlock = async () => {
    if (!profile || !partner) return;
    closeRtcSession();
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

  const connectionLabel =
    peerStatus === 'connected'
      ? 'Video live'
      : peerStatus === 'connecting'
      ? 'Connecting video'
      : peerStatus === 'negotiating'
      ? 'Negotiating'
      : peerStatus === 'disconnected'
      ? 'Reconnecting'
      : peerStatus === 'failed'
      ? 'Video unavailable'
      : 'Starting';

  return (
    <div
      className={`mx-auto px-4 sm:px-6 py-4 sm:py-6 ${
        (phase === 'connected' || phase === 'ended') && isVideoSession
          ? 'max-w-[1560px]'
          : 'max-w-5xl'
      }`}
    >
      <AnimatePresence mode="wait">
        {/* ---------- IDLE: Mode Selection + Camera/Mic Permission Check ---------- */}
        {phase === 'idle' && (
          <motion.div
            key="idle"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="strngr-card rounded-2xl p-5 sm:p-8 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {isAdult ? 'Start a live video or text chat' : 'Start a moderated text chat'}
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  Matched exclusively with verified members in your age cohort ({profile.ageGroup}).
                </p>
              </div>
              <button
                onClick={onOpenRooms}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-sm text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-4 h-4 text-cyan-300" />
                Group Rooms
              </button>
            </div>

            {/* Chat Mode Switcher (Video locked strictly for 13–17) */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex p-1 rounded-xl bg-[#0a0b18] border border-violet-300/15">
                {isAdult ? (
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('video')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      chatMode === 'video'
                        ? 'bg-gradient-to-r from-violet-600/40 to-cyan-500/30 text-white border border-cyan-400/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    Video Chat
                  </button>
                ) : (
                  <span
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-slate-500 cursor-not-allowed whitespace-nowrap shrink-0"
                    title="Random stranger video is available only for verified adults (18+)"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Video Chat (18+ Only)
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleSwitchMode('text')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    chatMode === 'text'
                      ? 'bg-violet-600/30 text-white border border-violet-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  Text Only
                </button>
              </div>

              <div className="inline-flex p-1 rounded-xl bg-[#0a0b18] border border-violet-300/15">
                <button
                  type="button"
                  onClick={() => setMatchMode('random')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    matchMode === 'random'
                      ? 'bg-white/10 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Random match
                </button>
                <button
                  type="button"
                  onClick={() => setMatchMode('interests')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    matchMode === 'interests'
                      ? 'bg-white/10 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Shared interests
                </button>
              </div>
            </div>

            {/* Underage safety explanation */}
            {!isAdult && (
              <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-400/20 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    Protected teen experience (13–17)
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Random stranger video matching is restricted to verified adult accounts (18+) to protect younger members. You have full access to moderated 1-on-1 text matching and teen-tier group rooms.
                  </p>
                </div>
              </div>
            )}

            {/* Pre-flight Camera & Microphone Check for 18+ Video Mode */}
            {isAdult && chatMode === 'video' && (
              <MediaPermissionGate
                localStream={localStream}
                cameraEnabled={cameraEnabled}
                micEnabled={micEnabled}
                onStreamReady={(stream) => {
                  setLocalStream(stream);
                  setCameraEnabled(true);
                  setMicEnabled(true);
                  setNotice(null);
                }}
                onToggleCamera={handleToggleCamera}
                onToggleMic={handleToggleMic}
                onUseTextInstead={() => handleSwitchMode('text')}
                onClearStream={() => setLocalStream(null)}
              />
            )}

            {notice && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 ${
                  notice.type === 'error'
                    ? 'bg-rose-500/10 border border-rose-500/25 text-rose-200'
                    : 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice.text}</span>
              </div>
            )}

            {/* Matching Preferences (Required Gender & Adult 18+ Age Group Selection) */}
            <div className="pt-5 border-t border-white/5 space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Matching preferences
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isAdult
                    ? 'Select all required preferences below. Adults can pick a specific 18+ age group or All (18+). Matches are enforced mutually.'
                    : 'Select your gender and matching preference below. Teen accounts (13–17) stay strictly inside the teen cohort.'}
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
                compact
              />
            </div>

            {/* Interests */}
            <div className="pt-5 border-t border-white/5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-300">
                  {matchMode === 'interests'
                    ? 'Interests to match on'
                    : 'Optional interests (highlights common ground)'}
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

            <div className="pt-5 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                {missingPreferences.length > 0 ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="text-amber-200">
                      Select {missingPreferences.join(', ')} to start.
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>
                      {chatMode === 'video'
                        ? 'Dual live WebRTC video · Side-by-side moderated text'
                        : 'Automated moderation · Mutual preference matching'}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={missingPreferences.length > 0 || (chatMode === 'video' && !localStream)}
                onClick={() => startSearching()}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl strngr-gradient-btn text-white font-display font-semibold text-sm sm:text-base transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                {chatMode === 'video' ? <Video className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
                {chatMode === 'video' ? 'Start Video Chat' : 'Find Someone Now'}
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
            className="strngr-card rounded-2xl p-8 sm:p-14 text-center relative overflow-hidden"
          >
            {/* Show own live preview while searching in video mode */}
            {chatMode === 'video' && localStream && (
              <div className="hidden sm:block absolute bottom-5 right-5 w-44 aspect-video rounded-xl overflow-hidden border border-violet-300/30 bg-[#06060e] shadow-xl">
                <video
                  ref={attachLocalVideo}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover -scale-x-100 ${cameraEnabled ? '' : 'opacity-0'}`}
                />
                {!cameraEnabled && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#080812]">
                    <CameraOff className="w-5 h-5 text-slate-500" />
                  </div>
                )}
              </div>
            )}

            <div className="relative w-32 h-32 mx-auto mb-8 flex items-center justify-center">
              <motion.div
                animate={{ scale: [1, 1.38, 1], opacity: [0.35, 0.08, 0.35] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 rounded-full border border-violet-400/50"
              />
              <motion.div
                animate={{ scale: [1, 1.65, 1], opacity: [0.22, 0.02, 0.22] }}
                transition={{ duration: 2.2, delay: 0.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 rounded-full border border-cyan-400/40"
              />
              <BrandLogo size="xl" />
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {phase === 'connecting'
                ? chatMode === 'video'
                  ? 'Connecting dual video session...'
                  : 'Connecting you now...'
                : chatMode === 'video'
                ? 'Searching for a video partner...'
                : 'Looking for someone in your cohort'}
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
              {phase === 'connecting'
                ? 'Setting up a secure real-time Firestore session and WebRTC signaling.'
                : `Match: ${preferredGender ? formatGenderLabel(preferredGender) : '—'} · Ages: ${
                    effectivePreferredAgeGroup
                      ? formatAgeGroupPreferenceLabel(effectivePreferredAgeGroup)
                      : '—'
                  } · ${matchMode === 'interests' ? 'Shared interests' : 'Random'} · Searching live (${searchElapsed}s)`}
            </p>

            {notice && (
              <div
                className={`mt-5 max-w-lg mx-auto p-3.5 rounded-xl text-xs flex items-start gap-2.5 text-left ${
                  notice.type === 'error'
                    ? 'bg-rose-500/10 border border-rose-500/25 text-rose-200'
                    : 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice.text}</span>
              </div>
            )}

            {phase === 'searching' && queueDiagnostics && (
              <div className="mt-5 max-w-md mx-auto space-y-2.5">
                {queueDiagnostics.blockedByInterests > 0 && (
                  <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-400/25 text-xs text-cyan-100 space-y-2">
                    <p>
                      {queueDiagnostics.blockedByInterests}{' '}
                      {queueDiagnostics.blockedByInterests === 1 ? 'member is' : 'members are'} waiting right now with different interests.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMatchMode('random');
                        startSearching(undefined, { matchMode: 'random' });
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 text-white font-medium transition-colors cursor-pointer"
                    >
                      Switch to Random Match
                    </button>
                  </div>
                )}

                {queueDiagnostics.skippedCount > 0 && (
                  <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-400/25 text-xs text-violet-100 space-y-2">
                    <p>
                      {queueDiagnostics.skippedCount} recently disconnected{' '}
                      {queueDiagnostics.skippedCount === 1 ? 'member is' : 'members are'} waiting right now.
                    </p>
                    <button
                      type="button"
                      onClick={handleResetSkipsAndSearch}
                      className="px-3.5 py-1.5 rounded-lg bg-violet-500/30 hover:bg-violet-500/40 text-white font-medium transition-colors cursor-pointer"
                    >
                      Allow Rematch Now
                    </button>
                  </div>
                )}

                {queueDiagnostics.blockedByInterests === 0 &&
                  queueDiagnostics.skippedCount === 0 &&
                  queueDiagnostics.blockedByPrefs > 0 &&
                  queueDiagnostics.compatibleCount === 0 && (
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {queueDiagnostics.blockedByPrefs}{' '}
                      {queueDiagnostics.blockedByPrefs === 1 ? 'member is' : 'members are'} waiting in{' '}
                      {chatMode === 'video' ? 'Video Chat' : 'Text Only'}, with different gender or age preferences.
                    </p>
                  )}

                {queueDiagnostics.waitingInSameMode === 0 &&
                  queueDiagnostics.waitingInOtherMode > 0 && (
                    <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/15 text-xs text-slate-200 space-y-2">
                      <p>
                        {queueDiagnostics.waitingInOtherMode}{' '}
                        {queueDiagnostics.waitingInOtherMode === 1 ? 'member is' : 'members are'} currently searching in{' '}
                        <span className="text-cyan-300 font-medium">
                          {chatMode === 'video' ? 'Text Only' : 'Video Chat'}
                        </span>{' '}
                        mode.
                      </p>
                      {chatMode === 'video' && (
                        <button
                          type="button"
                          onClick={() => {
                            handleSwitchMode('text');
                            startSearching(undefined, { chatMode: 'text' });
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-colors cursor-pointer"
                        >
                          Switch to Text Only
                        </button>
                      )}
                    </div>
                  )}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              {phase === 'searching' ? (
                <>
                  <button
                    onClick={cancelSearch}
                    className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Change Preferences
                  </button>
                  <button
                    onClick={onOpenRooms}
                    className="px-5 py-2.5 rounded-xl border border-violet-300/20 hover:border-cyan-400/45 text-cyan-300 text-sm font-medium transition-colors cursor-pointer"
                  >
                    Explore Group Rooms
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-2 text-sm text-cyan-300">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Syncing connection...
                </span>
              )}
            </div>

            {phase === 'searching' && searchElapsed >= 10 && !notice && (
              <div className="mt-6 space-y-3 max-w-md mx-auto">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Still listening live for a mutually compatible match. If nobody matches right now, try selecting{' '}
                  <span className="text-cyan-300 font-medium">All</span> for gender or{' '}
                  <span className="text-cyan-300 font-medium">All (18+)</span> for age group, and ensure both accounts are in the same mode ({chatMode === 'video' ? 'Video Chat' : 'Text Only'}).
                </p>
                {recentPartnerUids.size > 0 && (
                  <button
                    type="button"
                    onClick={handleResetSkipsAndSearch}
                    className="text-xs font-medium text-violet-300 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
                  >
                    Allow recently disconnected partners (blocked users stay excluded)
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* ---------- CONNECTED / ENDED: Dual Side-by-Side Video + Persistent Chat Panel ---------- */}
        {(phase === 'connected' || phase === 'ended') && conversation && partner && (
          <motion.div
            key="connected"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className={
              conversation.chatMode === 'video' && isAdult
                ? 'flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-6.75rem)] lg:min-h-[560px] lg:max-h-[860px]'
                : 'strngr-card rounded-2xl overflow-hidden flex flex-col h-[calc(100vh-8.5rem)] min-h-[500px] max-h-[820px]'
            }
          >
            {/* ===== DUAL VIDEO WORKSPACE (Stranger Primary + Your Live Camera Side-by-Side) ===== */}
            {conversation.chatMode === 'video' && isAdult && (
              <div
                ref={videoStageRef}
                className={`flex-1 min-w-0 flex flex-col gap-3 ${
                  isFullscreen ? 'bg-[#080812] p-4 h-screen w-screen' : ''
                }`}
              >
                {/* Dedicated remote audio element so video never gets blocked by browser audio autoplay */}
                <audio ref={attachRemoteAudio} autoPlay playsInline className="hidden" />

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.28fr_1fr] gap-3 flex-1 min-h-0">
                  {/* Primary Panel: Stranger's Live WebRTC Video */}
                  <div className="relative rounded-2xl overflow-hidden border border-violet-300/20 bg-[#05050d] min-h-[250px] sm:min-h-[320px] lg:min-h-0 flex items-center justify-center shadow-[0_0_40px_rgba(124,58,237,0.14)]">
                    <video
                      ref={attachRemoteVideo}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover transition-opacity duration-300 ${
                        remoteStream &&
                        remoteStream.getVideoTracks().length > 0 &&
                        peerStatus === 'connected' &&
                        partnerCameraOn &&
                        conversation.status === 'active'
                          ? 'opacity-100'
                          : 'opacity-0'
                      }`}
                    />

                    {/* Real connection, camera-off, or ended overlay */}
                    {(!remoteStream ||
                      remoteStream.getVideoTracks().length === 0 ||
                      peerStatus !== 'connected' ||
                      !partnerCameraOn ||
                      conversation.status === 'ended') && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#090a18] via-[#070711] to-[#0b0d1f]">
                        {conversation.status === 'ended' ? (
                          <div className="space-y-4 max-w-sm">
                            <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto">
                              <PhoneOff className="w-7 h-7 text-slate-400" />
                            </div>
                            <h3 className="font-display text-xl font-bold text-white">
                              {conversation.endedByUid === profile.uid
                                ? 'You ended the video chat'
                                : `${partner.name} left the chat`}
                            </h3>
                            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                              <button
                                onClick={handleNextConversation}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold cursor-pointer"
                              >
                                <SkipForward className="w-4 h-4" />
                                Next Participant
                              </button>
                              <button
                                onClick={handleExitToLobby}
                                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-sm font-medium cursor-pointer"
                              >
                                Change Preferences
                              </button>
                            </div>
                          </div>
                        ) : remoteStream && peerStatus === 'connected' && !partnerCameraOn ? (
                          <div className="space-y-3">
                            <div
                              className={`h-16 w-16 rounded-2xl bg-gradient-to-br ${avatarGradientClass(
                                partner.color
                              )} flex items-center justify-center font-display text-2xl font-bold text-white mx-auto opacity-85`}
                            >
                              {partner.name[0]?.toUpperCase() || 'S'}
                            </div>
                            <div>
                              <p className="font-display text-base font-bold text-white">{partner.name}</p>
                              <p className="text-xs text-slate-400 mt-1 inline-flex items-center gap-1.5">
                                <CameraOff className="w-3.5 h-3.5" />
                                Camera is turned off
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4 max-w-sm">
                            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                              {peerStatus !== 'failed' && (
                                <motion.div
                                  animate={{ scale: [1, 1.35, 1], opacity: [0.4, 0.08, 0.4] }}
                                  transition={{ duration: 1.8, repeat: Infinity }}
                                  className="absolute inset-0 rounded-full border border-cyan-400/50"
                                />
                              )}
                              <div
                                className={`h-14 w-14 rounded-2xl bg-gradient-to-br ${avatarGradientClass(
                                  partner.color
                                )} flex items-center justify-center font-display text-xl font-bold text-white`}
                              >
                                {partner.name[0]?.toUpperCase() || 'S'}
                              </div>
                            </div>
                            <div className="space-y-2.5">
                              <p className="font-display text-lg font-bold text-white">{partner.name}</p>
                              <p className={`text-xs flex items-center justify-center gap-2 ${peerStatus === 'failed' ? 'text-rose-300' : 'text-cyan-300'}`}>
                                {peerStatus === 'failed' ? (
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                )}
                                {peerStatus === 'failed'
                                  ? 'Direct video link failed — networks may be blocking P2P'
                                  : peerStatus === 'disconnected'
                                  ? 'Connection interrupted — trying to reconnect'
                                  : 'Connecting participant camera...'}
                              </p>
                              {(peerStatus === 'failed' || peerStatus === 'disconnected') && (
                                <button
                                  type="button"
                                  onClick={handleRetryVideo}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-xs font-semibold text-white transition-colors cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Retry Video Connection
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Top Stranger Identity & Block Button */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#080812]/78 backdrop-blur-md border border-white/10 pointer-events-auto">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            conversation.status === 'ended'
                              ? 'bg-slate-500'
                              : peerStatus === 'connected'
                              ? 'bg-emerald-400'
                              : peerStatus === 'failed'
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-[140px]">
                          {partner.name}
                        </span>
                        <span className="text-[11px] text-slate-300 hidden sm:inline">
                          · {conversation.status === 'ended' ? 'Ended' : !partnerCameraOn && peerStatus === 'connected' ? 'Camera off' : connectionLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 pointer-events-auto">
                        {audioBlocked && conversation.status === 'active' && (
                          <button
                            type="button"
                            onClick={handleEnableSound}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-cyan-500/30 hover:bg-cyan-500/45 backdrop-blur-md border border-cyan-400/45 text-xs font-semibold text-white transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Enable Sound</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleQuickBlock}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#080812]/78 hover:bg-rose-600/35 backdrop-blur-md border border-white/10 text-xs text-slate-200 hover:text-rose-100 transition-colors cursor-pointer"
                          title="Block participant"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Block</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Secondary Panel: Current User's Live Mirrored WebRTC Video */}
                  <div className="relative rounded-2xl overflow-hidden border border-cyan-400/25 bg-[#05050d] min-h-[190px] sm:min-h-[320px] lg:min-h-0 flex items-center justify-center shadow-[0_0_30px_rgba(34,211,238,0.08)]">
                    <video
                      ref={attachLocalVideo}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
                        localStream && cameraEnabled ? 'opacity-100' : 'opacity-0'
                      }`}
                    />

                    {(!localStream || !cameraEnabled) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center bg-gradient-to-br from-[#0b0d1e] to-[#070711]">
                        <div
                          className={`h-14 w-14 rounded-2xl bg-gradient-to-br ${avatarGradientClass(
                            profile.avatarColor
                          )} flex items-center justify-center font-display text-xl font-bold text-white opacity-80`}
                        >
                          {profile.displayName[0]?.toUpperCase() || 'Y'}
                        </div>
                        <p className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                          <CameraOff className="w-3.5 h-3.5" />
                          {localStream ? 'Your camera is off' : 'Camera unavailable'}
                        </p>
                      </div>
                    )}

                    {/* Top Local Label & Status */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#080812]/78 backdrop-blur-md border border-white/10">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            localStream && cameraEnabled ? 'bg-cyan-400' : 'bg-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-xs sm:text-sm font-semibold text-white">You</span>
                        <span className="text-[11px] text-slate-300 hidden sm:inline">
                          · {localStream && cameraEnabled ? 'Live' : 'Camera off'}
                        </span>
                      </div>

                      {!micEnabled ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/25 backdrop-blur-md border border-rose-400/40 text-xs text-rose-100">
                          <MicOff className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Muted</span>
                        </div>
                      ) : (
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs transition-colors ${
                            inCallMicActive
                              ? 'bg-emerald-500/25 border-emerald-400/45 text-emerald-100'
                              : 'bg-[#080812]/70 border-white/10 text-slate-300'
                          }`}
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{inCallMicActive ? 'Speaking' : 'Mic live'}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Floating Control Bar anchored beneath both feeds so neither face is obscured */}
                <div className="flex items-center justify-center">
                  <div className="flex items-center gap-1.5 sm:gap-2 px-3 py-2 rounded-2xl bg-[#0d0e1f]/90 backdrop-blur-xl border border-violet-300/20 shadow-[0_8px_32px_rgba(0,0,0,0.45)] max-w-full overflow-x-auto">
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      className={`h-10 w-10 sm:h-11 sm:w-11 rounded-xl inline-flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0 ${
                        micEnabled
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'bg-rose-500/30 hover:bg-rose-500/40 text-rose-100 border border-rose-400/40'
                      }`}
                      title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                      aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                    >
                      {micEnabled ? <Mic className="w-4 h-4 sm:w-5 sm:h-5" /> : <MicOff className="w-4 h-4 sm:w-5 sm:h-5" />}
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleSpeaker}
                      className={`h-10 w-10 sm:h-11 sm:w-11 rounded-xl inline-flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0 ${
                        !speakerMuted
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'bg-amber-500/30 hover:bg-amber-500/40 text-amber-100 border border-amber-400/40'
                      }`}
                      title={speakerMuted ? 'Unmute partner audio' : 'Mute partner audio'}
                      aria-label={speakerMuted ? 'Unmute partner audio' : 'Mute partner audio'}
                    >
                      {speakerMuted ? (
                        <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                      ) : (
                        <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleCamera}
                      className={`h-10 w-10 sm:h-11 sm:w-11 rounded-xl inline-flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0 ${
                        cameraEnabled
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'bg-rose-500/30 hover:bg-rose-500/40 text-rose-100 border border-rose-400/40'
                      }`}
                      title={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                      aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                    >
                      {cameraEnabled ? (
                        <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
                      ) : (
                        <CameraOff className="w-4 h-4 sm:w-5 sm:h-5" />
                      )}
                    </button>

                    <span className="h-6 w-px bg-white/10 mx-0.5 shrink-0" aria-hidden="true" />

                    <button
                      type="button"
                      onClick={handleNextConversation}
                      className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl strngr-gradient-btn text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer whitespace-nowrap shrink-0"
                      title="Next participant"
                    >
                      <SkipForward className="w-4 h-4" />
                      <span>Next</span>
                    </button>

                    {conversation.status === 'active' && (
                      <button
                        type="button"
                        onClick={handleEndConversation}
                        className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-rose-600/85 hover:bg-rose-500 text-white inline-flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0"
                        title="End conversation"
                        aria-label="End conversation"
                      >
                        <PhoneOff className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-white/10 hover:bg-rose-500/25 text-slate-200 hover:text-rose-200 inline-flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0"
                      title="Report participant"
                      aria-label="Report participant"
                    >
                      <Flag className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 inline-flex items-center justify-center transition-all hover:scale-105 cursor-pointer shrink-0"
                      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen video'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen video'}
                    >
                      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ===== PERSISTENT TEXT MESSAGING PANEL (Alongside both video panels on desktop, accessible below on mobile) ===== */}
            <div
              className={
                conversation.chatMode === 'video' && isAdult
                  ? 'w-full lg:w-[340px] xl:w-[375px] shrink-0 strngr-card rounded-2xl overflow-hidden flex flex-col min-h-[340px] max-h-[460px] lg:max-h-none'
                  : 'flex-1 flex flex-col overflow-hidden'
              }
            >
              {/* Header */}
              <div className="px-4 py-3.5 border-b border-violet-300/10 bg-[#0b0c1c] flex items-center justify-between gap-2">
                {conversation.chatMode === 'video' && isAdult ? (
                  <div className="min-w-0">
                    <h2 className="font-display font-semibold text-white text-sm truncate">
                      Chat with {partner.name}
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate">
                      {conversation.sharedInterests.length > 0
                        ? `Shared: ${conversation.sharedInterests.slice(0, 3).join(', ')}`
                        : `Cohort ${conversation.ageGroup} · Real-time`}
                    </p>
                  </div>
                ) : (
                  <>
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
                          <span className="inline-flex items-center gap-1.5 text-xs shrink-0">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                conversation.status === 'active' ? 'bg-emerald-400' : 'bg-slate-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span className={conversation.status === 'active' ? 'text-emerald-300' : 'text-slate-400'}>
                              {conversation.status === 'active' ? 'Connected' : 'Ended'}
                            </span>
                          </span>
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
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors cursor-pointer"
                        title="Report user"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Report</span>
                      </button>
                      <button
                        onClick={handleQuickBlock}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors cursor-pointer"
                        title="Block user"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Block</span>
                      </button>
                      {conversation.status === 'active' && (
                        <button
                          onClick={handleEndConversation}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          End
                        </button>
                      )}
                      <button
                        onClick={handleNextConversation}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg strngr-gradient-btn text-white text-xs font-semibold cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Next
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
                <div className="text-center text-[11px] text-slate-500 pb-1">
                  Personal contact details are automatically redacted.
                </div>

                {messages.map((msg) => {
                  const isMine = msg.senderUid === profile.uid;
                  const hidden = !isMine && shouldHideMessage(msg.text, msg.moderationStatus, profile.strictModeration);
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words ${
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
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500 font-mono tabular-nums px-1">
                        <span>{formatShortTime(msg.createdAt)}</span>
                        {isMine && (
                          <span
                            className="inline-flex items-center gap-0.5 text-cyan-400/80"
                            title={msg.hasPendingWrites ? 'Sending...' : 'Delivered'}
                          >
                            {msg.hasPendingWrites ? (
                              <Check className="w-3 h-3 text-slate-400" />
                            ) : (
                              <CheckCheck className="w-3 h-3 text-cyan-400" />
                            )}
                          </span>
                        )}
                        {msg.moderationStatus === 'flagged' && (
                          <span className="text-amber-400 font-sans">· Moderated</span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {partnerIsTyping && (
                  <div className="flex items-center gap-1.5 text-xs text-cyan-300/90 pl-1">
                    <span>{partner.name} is typing</span>
                    <motion.span
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1, repeat: Infinity }}
                    >
                      ...
                    </motion.span>
                  </div>
                )}

                {conversation.status === 'ended' && conversation.chatMode !== 'video' && (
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
                  className={`mx-3 mb-2 px-3 py-2 rounded-xl text-[11px] flex items-center gap-2 ${
                    notice.type === 'error'
                      ? 'bg-rose-500/10 border border-rose-500/25 text-rose-200'
                      : notice.type === 'warning'
                      ? 'bg-amber-500/10 border border-amber-500/25 text-amber-200'
                      : 'bg-cyan-500/10 border border-cyan-500/25 text-cyan-200'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="leading-snug">{notice.text}</span>
                </div>
              )}

              {/* Message Input (Enter to send, video never disappears) */}
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-violet-300/10 bg-[#0b0c1c] flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={1000}
                  disabled={conversation.status !== 'active' || sending}
                  value={draft}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  placeholder={
                    conversation.status === 'active'
                      ? 'Message (Enter to send)...'
                      : 'Conversation ended'
                  }
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#080812] border border-violet-300/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={conversation.status !== 'active' || sending || !draft.trim()}
                  className="inline-flex items-center justify-center h-10 w-10 rounded-xl strngr-gradient-btn text-white disabled:opacity-40 cursor-pointer shrink-0"
                  aria-label="Send message"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            </div>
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
            closeRtcSession();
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
