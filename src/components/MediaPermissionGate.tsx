import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { stopMediaStream } from '../lib/webrtc';

interface MediaPermissionGateProps {
  localStream: MediaStream | null;
  cameraEnabled: boolean;
  micEnabled: boolean;
  onStreamReady: (stream: MediaStream) => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onUseTextInstead: () => void;
  onClearStream: () => void;
}

type PermissionStateKind = 'idle' | 'requesting' | 'granted' | 'denied' | 'missing' | 'busy' | 'unsupported';

export function MediaPermissionGate({
  localStream,
  cameraEnabled,
  micEnabled,
  onStreamReady,
  onToggleCamera,
  onToggleMic,
  onUseTextInstead,
  onClearStream,
}: MediaPermissionGateProps) {
  const [permState, setPermState] = useState<PermissionStateKind>(
    localStream ? 'granted' : 'idle'
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  const previewRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const attachPreviewRef = (el: HTMLVideoElement | null) => {
    previewRef.current = el;
    if (!el) return;
    el.muted = true;
    el.playsInline = true;
    if (localStream) {
      if (el.srcObject !== localStream) {
        el.srcObject = localStream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  };

  useEffect(() => {
    setPermState(localStream ? 'granted' : (prev) => (prev === 'granted' ? 'idle' : prev));
  }, [localStream]);

  // Keep live stream attached whenever localStream changes
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    el.muted = true;
    el.playsInline = true;
    if (localStream) {
      if (el.srcObject !== localStream) {
        el.srcObject = localStream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [localStream, permState]);

  // Real-time Web Audio microphone level tester
  useEffect(() => {
    if (!localStream || !micEnabled) {
      setMicLevel(0);
      return;
    }
    const audioTracks = localStream.getAudioTracks();
    if (audioTracks.length === 0) {
      setMicLevel(0);
      return;
    }

    let cancelled = false;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (cancelled) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const normalized = Math.min(100, Math.round((avg / 75) * 100));
        setMicLevel(normalized);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Ignore if AudioContext unavailable
    }

    return () => {
      cancelled = true;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [localStream, micEnabled]);

  const requestAccess = async () => {
    setErrorMessage('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermState('unsupported');
      setErrorMessage('Your browser does not support camera and microphone capture for WebRTC video.');
      return;
    }

    setPermState('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      onStreamReady(stream);
      setPermState('granted');
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setPermState('denied');
        setErrorMessage('Camera or microphone permission was denied by your browser.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setPermState('missing');
        setErrorMessage('No camera or microphone was detected on this device.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setPermState('busy');
        setErrorMessage('Your camera or microphone is currently in use by another app.');
      } else {
        setPermState('denied');
        setErrorMessage(err instanceof Error ? err.message : 'Unable to access camera and microphone.');
      }
    }
  };

  const handleTurnOffPreview = () => {
    stopMediaStream(localStream);
    onClearStream();
    setPermState('idle');
  };

  return (
    <div className="rounded-2xl border border-violet-300/15 bg-[#0b0c1c]/80 overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Camera Preview Area */}
        <div className="lg:col-span-7 relative min-h-[260px] sm:min-h-[320px] bg-[#06060e] flex items-center justify-center overflow-hidden">
          {localStream && permState === 'granted' ? (
            <>
              <video
                ref={attachPreviewRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
                  cameraEnabled ? 'opacity-100' : 'opacity-0'
                }`}
              />
              {!cameraEnabled && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#080812]">
                  <CameraOff className="w-8 h-8 text-slate-500" />
                  <p className="text-sm text-slate-400">Your camera is paused</p>
                </div>
              )}

              {/* Compact preview toggle controls */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#080812]/80 backdrop-blur-md border border-white/10">
                <button
                  type="button"
                  onClick={onToggleMic}
                  className={`h-10 w-10 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer ${
                    micEnabled
                      ? 'bg-white/10 hover:bg-white/15 text-white'
                      : 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30'
                  }`}
                  title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                  aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                >
                  {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={onToggleCamera}
                  className={`h-10 w-10 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer ${
                    cameraEnabled
                      ? 'bg-white/10 hover:bg-white/15 text-white'
                      : 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30'
                  }`}
                  title={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                  aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}
                >
                  {cameraEnabled ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleTurnOffPreview}
                  className="px-3 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Stop Preview
                </button>
              </div>
            </>
          ) : (
            <div className="p-8 text-center space-y-3 max-w-sm">
              <div className="w-14 h-14 rounded-2xl bg-violet-500/15 text-violet-300 flex items-center justify-center mx-auto">
                {permState === 'requesting' ? (
                  <Loader2 className="w-7 h-7 animate-spin text-cyan-300" />
                ) : permState === 'denied' || permState === 'missing' || permState === 'busy' ? (
                  <AlertTriangle className="w-7 h-7 text-amber-300" />
                ) : (
                  <Video className="w-7 h-7" />
                )}
              </div>
              <p className="font-display font-semibold text-white">
                {permState === 'requesting'
                  ? 'Waiting for browser permission...'
                  : permState === 'denied'
                  ? 'Permission blocked'
                  : permState === 'missing'
                  ? 'Device not detected'
                  : permState === 'busy'
                  ? 'Camera or mic is busy'
                  : 'Camera preview is off'}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {permState === 'idle'
                  ? 'STRNGR never activates your camera or microphone until you grant explicit browser permission.'
                  : errorMessage || 'Follow your browser prompt to continue.'}
              </p>
            </div>
          )}
        </div>

        {/* Permission & Mic Test Details */}
        <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-6 border-t lg:border-t-0 lg:border-l border-violet-300/10">
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Camera & microphone check
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                WebRTC sends video and audio directly between matched adults (18+). Preview your feed and test your mic before joining.
              </p>
            </div>

            {permState === 'granted' && localStream ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Microphone level</span>
                    <span className="text-cyan-300 font-mono tabular-nums">
                      {micEnabled ? `${micLevel}%` : 'Muted'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-400 to-cyan-400 transition-[width] duration-75"
                      style={{ width: `${micEnabled ? micLevel : 0}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Speak normally to verify your microphone responds.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs text-emerald-300 pt-1">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Ready for live video matching</span>
                </div>
              </div>
            ) : permState === 'denied' ? (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-100 space-y-2 leading-relaxed">
                <p className="font-semibold text-amber-200">How to enable permissions:</p>
                <ol className="list-decimal list-inside space-y-1 text-amber-100/85">
                  <li>Click the camera or lock icon in your browser address bar.</li>
                  <li>Set Camera and Microphone to <strong>Allow</strong>.</li>
                  <li>Click <strong>Retry Permission</strong> below.</li>
                </ol>
              </div>
            ) : permState === 'missing' || permState === 'busy' || permState === 'unsupported' ? (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-100 leading-relaxed">
                {errorMessage} You can close other video apps and retry, or switch to moderated text chat anytime.
              </div>
            ) : (
              <ul className="space-y-2 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <Camera className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                  <span>Camera streams your live preview and connects when matched.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Mic className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                  <span>Microphone lets you talk with a live audio test meter.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                  <span>Streams stop immediately when you leave or end a call.</span>
                </li>
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            {permState !== 'granted' && (
              <button
                type="button"
                onClick={requestAccess}
                disabled={permState === 'requesting'}
                className="w-full py-2.5 px-4 rounded-xl strngr-gradient-btn text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
              >
                {permState === 'requesting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : permState === 'denied' || permState === 'missing' || permState === 'busy' ? (
                  <RefreshCw className="w-4 h-4" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                {permState === 'denied' || permState === 'missing' || permState === 'busy'
                  ? 'Retry Permission'
                  : 'Allow Camera & Microphone'}
              </button>
            )}

            <button
              type="button"
              onClick={onUseTextInstead}
              className="w-full py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Use text-only chat instead
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
