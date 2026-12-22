import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  limit,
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
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];

  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME as string | undefined;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined;

  if (turnUrl && turnUrl.trim()) {
    servers.push({
      urls: turnUrl.trim(),
      username: turnUsername || undefined,
      credential: turnCredential || undefined,
    });
  }

  return servers;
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
  let handledOfferIds = new Set<string>();
  let handledAnswerIds = new Set<string>();
  let handledIceIds = new Set<string>();
  let pendingCandidates: RTCIceCandidateInit[] = [];
  const createdSignalIds: string[] = [];

  const pc = new RTCPeerConnection({ iceServers: buildIceServers() });
  const remoteStream = new MediaStream();

  // Attach local audio & video tracks
  localStream.getTracks().forEach((track) => {
    pc.addTrack(track, localStream);
  });

  const emitSignal = async (type: WebRTCSignal['type'], payloadObj: unknown) => {
    if (closed) return;
    const id = genSignalId(type);
    const payload = JSON.stringify(payloadObj);
    if (payload.length > 11900) {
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
        onError(
          err instanceof Error
            ? `Signaling error: ${err.message}`
            : 'Unable to send WebRTC signaling data.'
        );
      }
    }
  };

  pc.ontrack = (event) => {
    if (closed) return;
    event.streams[0]?.getTracks().forEach((track) => {
      if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }
    });
    if (event.streams.length === 0 && event.track) {
      if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }
    }
    onRemoteStream(remoteStream);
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
      onStatusChange('connected');
    } else if (cs === 'failed' || ice === 'failed') {
      onStatusChange('failed');
    } else if (cs === 'disconnected' || ice === 'disconnected') {
      onStatusChange('disconnected');
    } else if (cs === 'connecting' || ice === 'checking') {
      onStatusChange('connecting');
    } else {
      onStatusChange('negotiating');
    }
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
    limit(150)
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
          }
        } catch (err) {
          if (!closed) {
            console.warn('WebRTC signal handling notice:', err);
          }
        }
      }
    },
    (error) => {
      if (!closed) {
        onError(error.message || 'Signaling subscription interrupted.');
      }
    }
  );

  // Offerer immediately creates and posts the SDP offer
  if (isOfferer) {
    (async () => {
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        if (closed) return;
        await pc.setLocalDescription(offer);
        await emitSignal('offer', { type: offer.type, sdp: offer.sdp });
      } catch (err) {
        if (!closed) {
          onError(
            err instanceof Error ? err.message : 'Unable to start WebRTC video negotiation.'
          );
          onStatusChange('failed');
        }
      }
    })();
  }

  return {
    replaceStreamTracks(stream: MediaStream) {
      if (closed) return;
      const senders = pc.getSenders();
      stream.getTracks().forEach((track) => {
        const existingSender = senders.find((s) => s.track && s.track.kind === track.kind);
        if (existingSender) {
          existingSender.replaceTrack(track).catch(() => {});
        }
      });
    },
    close() {
      if (closed) return;
      closed = true;
      unsubscribeSignals();
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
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
