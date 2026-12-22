import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import type { WebRTCSignal } from '../types/strngr';

export type PeerConnectionStatus =
  | 'idle'
  | 'negotiating'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed';

export function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302',
        'stun:stun4.l.google.com:19302',
        'stun:stun.cloudflare.com:3478',
      ],
    },
  ];

  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME as string | undefined;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined;

  if (turnUrl && turnUrl.trim()) {
    const urls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      servers.push({
        urls,
        username: turnUsername?.trim() || undefined,
        credential: turnCredential?.trim() || undefined,
      });
    }
  }

  return servers;
}

export function hasConfiguredTurnServer(): boolean {
  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  return Boolean(turnUrl && turnUrl.trim().length > 0);
}

export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks
    }
  });
}

function genSignalId(type: WebRTCSignal['type']): string {
  return `sig_${type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface VideoSessionHandle {
  close: () => void;
  replaceStreamTracks: (stream: MediaStream) => void;
  restartIce: () => void;
}

/**
 * Coordinates a real peer-to-peer WebRTC connection using Cloud Firestore as the
 * signaling channel. Deterministic caller/callee role:
 * - p1Uid (the user who created the matched conversation) is always the Offerer.
 * - p2Uid (the waiting user who was claimed) is always the Answerer.
 */
export function startWebRTCSession(params: {
  conversationId: string;
  myUid: string;
  partnerUid: string;
  isOfferer: boolean;
  localStream: MediaStream;
  onRemoteStream: (stream: MediaStream) => void;
  onStatusChange: (status: PeerConnectionStatus) => void;
  onError: (message: string) => void;
}): VideoSessionHandle {
  const {
    conversationId,
    myUid,
    partnerUid,
    isOfferer,
    localStream,
    onRemoteStream,
    onStatusChange,
    onError,
  } = params;

  let closed = false;
  let remoteDescriptionSet = false;
  let restartAttempts = 0;
  let restartTimer: number | null = null;
  let offerPosted = false;
  const maxAutoRestarts = 2;

  const handledOfferIds = new Set<string>();
  const handledAnswerIds = new Set<string>();
  const handledIceIds = new Set<string>();
  const handledRestartIds = new Set<string>();
  const pendingCandidates: RTCIceCandidateInit[] = [];
  const createdSignalIds: string[] = [];

  const pc = new RTCPeerConnection({
    iceServers: buildIceServers(),
    iceCandidatePoolSize: 4,
  });

  // Track received remote tracks and always emit a fresh MediaStream clone so React re-renders
  const remoteTracksMap = new Map<string, MediaStreamTrack>();

  const emitRemoteStreamSnapshot = () => {
    if (closed) return;
    const liveTracks = Array.from(remoteTracksMap.values()).filter(
      (t) => t.readyState !== 'ended'
    );
    if (liveTracks.length === 0) return;
    onRemoteStream(new MediaStream(liveTracks));
  };

  // Attach local audio & video tracks; add recvonly transceivers if either kind is absent
  const localVideoTracks = localStream.getVideoTracks().filter((t) => t.readyState !== 'ended');
  const localAudioTracks = localStream.getAudioTracks().filter((t) => t.readyState !== 'ended');

  if (localAudioTracks.length > 0) {
    localAudioTracks.forEach((track) => pc.addTrack(track, localStream));
  } else {
    try {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    } catch {
      // Ignore if unsupported
    }
  }

  if (localVideoTracks.length > 0) {
    localVideoTracks.forEach((track) => pc.addTrack(track, localStream));
  } else {
    try {
      pc.addTransceiver('video', { direction: 'recvonly' });
    } catch {
      // Ignore if unsupported
    }
  }

  const emitSignal = async (type: WebRTCSignal['type'], payloadObj: unknown) => {
    if (closed) return;
    const id = genSignalId(type);
    const payload = JSON.stringify(payloadObj);
    if (payload.length > 23900) {
      onError('WebRTC session description exceeded signaling payload limit.');
      return;
    }
    createdSignalIds.push(id);
    try {
      await setDoc(doc(db, 'conversations', conversationId, 'signals', id), {
        id,
        conversationId,
        senderUid: myUid,
        recipientUid: partnerUid,
        type,
        payload,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      if (!closed) {
        console.error('WebRTC signaling write failed:', { type, err });
        onError(
          err instanceof Error
            ? `Signaling error: ${err.message}`
            : 'Unable to send WebRTC signaling data.'
        );
      }
    }
  };

  const sendOffer = async (iceRestart = false) => {
    if (closed) return;
    if (pc.signalingState !== 'stable' && !iceRestart) return;
    try {
      const offer = await pc.createOffer({
        iceRestart,
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (closed) return;
      await pc.setLocalDescription(offer);
      offerPosted = true;
      await emitSignal('offer', { type: offer.type, sdp: offer.sdp });
      onStatusChange('connecting');
    } catch (err) {
      if (!closed) {
        console.error('WebRTC createOffer failed:', err);
        onError(
          err instanceof Error ? err.message : 'Unable to start WebRTC video negotiation.'
        );
        onStatusChange('failed');
      }
    }
  };

  const triggerRestart = (isManual = false) => {
    if (closed) return;
    if (!isManual && restartAttempts >= maxAutoRestarts) {
      onStatusChange('failed');
      return;
    }
    if (!isManual) {
      restartAttempts += 1;
    } else {
      restartAttempts = 0;
    }

    onStatusChange('connecting');
    if (isOfferer) {
      sendOffer(true);
    } else {
      emitSignal('restart', { reason: isManual ? 'manual' : 'ice_failed', at: Date.now() });
    }
  };

  pc.ontrack = (event) => {
    if (closed) return;
    const incomingTracks: MediaStreamTrack[] = [];
    if (event.streams && event.streams.length > 0) {
      event.streams.forEach((stream) => {
        stream.getTracks().forEach((t) => incomingTracks.push(t));
      });
    }
    if (event.track) {
      incomingTracks.push(event.track);
    }

    let addedOrChanged = false;
    for (const track of incomingTracks) {
      if (!remoteTracksMap.has(track.id)) {
        remoteTracksMap.set(track.id, track);
        addedOrChanged = true;
        track.onunmute = () => emitRemoteStreamSnapshot();
        track.onended = () => emitRemoteStreamSnapshot();
      }
    }

    if (addedOrChanged || remoteTracksMap.size > 0) {
      emitRemoteStreamSnapshot();
    }
  };

  pc.onicecandidate = (event) => {
    if (event.candidate && !closed) {
      emitSignal('ice', event.candidate.toJSON());
    }
  };

  const syncStatus = () => {
    if (closed) return;
    const cs = pc.connectionState;
    const ice = pc.iceConnectionState;

    if (cs === 'connected' || ice === 'connected' || ice === 'completed') {
      restartAttempts = 0;
      if (restartTimer) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      onStatusChange('connected');
      emitRemoteStreamSnapshot();
      return;
    }

    if (cs === 'failed' || ice === 'failed') {
      if (restartAttempts < maxAutoRestarts && !restartTimer) {
        onStatusChange('connecting');
        restartTimer = window.setTimeout(() => {
          restartTimer = null;
          if (!closed && (pc.connectionState === 'failed' || pc.iceConnectionState === 'failed')) {
            triggerRestart(false);
          }
        }, 1200);
      } else if (restartAttempts >= maxAutoRestarts) {
        onStatusChange('failed');
      }
      return;
    }

    if (cs === 'disconnected' || ice === 'disconnected') {
      onStatusChange('disconnected');
      if (restartAttempts < maxAutoRestarts && !restartTimer) {
        restartTimer = window.setTimeout(() => {
          restartTimer = null;
          if (
            !closed &&
            (pc.connectionState === 'disconnected' ||
              pc.iceConnectionState === 'disconnected' ||
              pc.iceConnectionState === 'failed')
          ) {
            triggerRestart(false);
          }
        }, 3500);
      }
      return;
    }

    if (cs === 'connecting' || ice === 'checking') {
      onStatusChange('connecting');
      return;
    }

    onStatusChange('negotiating');
  };

  pc.onconnectionstatechange = syncStatus;
  pc.oniceconnectionstatechange = syncStatus;

  const flushPendingCandidates = async () => {
    while (pendingCandidates.length > 0 && remoteDescriptionSet && !closed) {
      const next = pendingCandidates.shift();
      if (next) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(next));
        } catch {
          // Ignore stale candidate race
        }
      }
    }
  };

  onStatusChange('negotiating');

  // Listen strictly to signals addressed to us inside this conversation
  const signalsQuery = query(
    collection(db, 'conversations', conversationId, 'signals'),
    where('recipientUid', '==', myUid),
    limit(200)
  );

  const unsubscribeSignals = onSnapshot(
    signalsQuery,
    async (snapshot) => {
      if (closed) return;
      for (const change of snapshot.docChanges()) {
        if (change.type !== 'added') continue;
        const signal = change.doc.data() as WebRTCSignal;

        try {
          if (signal.type === 'offer' && !isOfferer && !handledOfferIds.has(signal.id)) {
            handledOfferIds.add(signal.id);
            const desc = JSON.parse(signal.payload) as RTCSessionDescriptionInit;
            if (pc.signalingState !== 'stable') {
              try {
                await pc.setLocalDescription({ type: 'rollback' });
              } catch {
                // Proceed if rollback not required
              }
            }
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            remoteDescriptionSet = true;
            await flushPendingCandidates();
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await emitSignal('answer', { type: answer.type, sdp: answer.sdp });
            onStatusChange('connecting');
          } else if (signal.type === 'answer' && isOfferer && !handledAnswerIds.has(signal.id)) {
            handledAnswerIds.add(signal.id);
            const desc = JSON.parse(signal.payload) as RTCSessionDescriptionInit;
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(desc));
              remoteDescriptionSet = true;
              await flushPendingCandidates();
              onStatusChange('connecting');
            }
          } else if (signal.type === 'ice' && !handledIceIds.has(signal.id)) {
            handledIceIds.add(signal.id);
            const cand = JSON.parse(signal.payload) as RTCIceCandidateInit;
            if (remoteDescriptionSet) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } else {
              pendingCandidates.push(cand);
            }
          } else if (signal.type === 'restart' && isOfferer && !handledRestartIds.has(signal.id)) {
            handledRestartIds.add(signal.id);
            await sendOffer(true);
          }
        } catch (err) {
          if (!closed) {
            console.warn('WebRTC signal handling notice:', { type: signal.type, err });
          }
        }
      }
    },
    (error) => {
      if (!closed) {
        console.error('WebRTC signaling listener error:', error);
        onError(error.message || 'Signaling subscription interrupted.');
      }
    }
  );

  // Offerer immediately creates and posts the initial SDP offer
  if (isOfferer && !offerPosted) {
    sendOffer(false);
  }

  return {
    replaceStreamTracks(stream: MediaStream) {
      if (closed) return;
      const senders = pc.getSenders();
      stream.getTracks().forEach((track) => {
        const existingSender = senders.find((s) => s.track && s.track.kind === track.kind);
        if (existingSender) {
          existingSender.replaceTrack(track).catch(() => {});
        } else {
          try {
            pc.addTrack(track, stream);
          } catch {
            // Ignore duplicate track
          }
        }
      });
    },
    restartIce() {
      triggerRestart(true);
    },
    close() {
      if (closed) return;
      closed = true;
      if (restartTimer) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      unsubscribeSignals();
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        remoteTracksMap.forEach((t) => {
          t.onunmute = null;
          t.onended = null;
        });
        remoteTracksMap.clear();
        pc.close();
      } catch {
        // Ignore close errors
      }
      // Best-effort cleanup of our ephemeral signaling docs
      createdSignalIds.forEach((id) => {
        deleteDoc(doc(db, 'conversations', conversationId, 'signals', id)).catch(() => {});
      });
    },
  };
}
