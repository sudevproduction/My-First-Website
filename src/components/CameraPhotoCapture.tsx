import React, { useCallback, useEffect, useRef, useState } from 'react';

interface CameraPhotoCaptureProps {
  label: string;
  photoDataUrl?: string;
  photoFilename?: string;
  locked?: boolean;
  statusBadge?: { text: string; tone: 'success' | 'warning' | 'critical' | 'accent' };
  onCapture: (dataUrl: string, filename: string) => void;
  onClear?: () => void;
}

function compressImageDataUrl(dataUrl: string, maxDim = 960): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const CameraPhotoCapture: React.FC<CameraPhotoCaptureProps> = ({
  label,
  photoDataUrl,
  photoFilename,
  locked = false,
  statusBadge,
  onCapture,
  onClear,
}) => {
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraFileRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const startLiveCamera = async (mode: 'environment' | 'user' = facingMode) => {
    if (locked) return;
    setCameraError(null);
    stopStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraFileRef.current?.click();
      return;
    }
    setLiveCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setLiveCameraOpen(false);
      setCameraError('Live camera unavailable in this browser. Opening device camera / photo picker.');
      cameraFileRef.current?.click();
    }
  };

  const snapPhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    const maxW = 960;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const fname = `CAM_${Date.now().toString().slice(-6)}.jpg`;
    stopStream();
    setLiveCameraOpen(false);
    onCapture(dataUrl, fname);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) return;
      const compressed = await compressImageDataUrl(raw);
      onCapture(compressed, file.name || `IMG_${Date.now().toString().slice(-6)}.jpg`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const badgeClass =
    statusBadge?.tone === 'success'
      ? 'bg-success-container text-on-success-container'
      : statusBadge?.tone === 'warning'
      ? 'bg-warning-container text-on-warning-container'
      : statusBadge?.tone === 'accent'
      ? 'bg-accent-container text-on-accent-container'
      : 'bg-critical-container text-on-critical-container';

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-xs text-light-on-surface">{label}</span>
        {statusBadge && (
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}`}>
            {statusBadge.text}
          </span>
        )}
      </div>

      {!locked && (
        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => startLiveCamera(facingMode)}
            className="min-h-11 rounded border-2 border-dashed border-accent bg-accent-container text-on-accent-container font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[18px]">photo_camera</span>
            <span>Open Camera</span>
          </button>
          <input
            ref={cameraFileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileInput}
            className="hidden"
          />
        </div>
      )}

      {cameraError && (
        <p className="text-[11px] text-warning font-semibold">{cameraError}</p>
      )}

      {liveCameraOpen && (
        <div className="rounded-md border border-accent bg-black overflow-hidden flex flex-col">
          <video ref={videoRef} playsInline muted className="w-full h-52 object-cover" />
          <div className="p-2.5 bg-light-primary flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(nextMode);
                startLiveCamera(nextMode);
              }}
              className="px-2.5 py-1.5 rounded bg-light-primary-container text-light-on-primary text-xs font-bold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">flip_camera_android</span>
              <span>Flip</span>
            </button>
            <button
              type="button"
              onClick={snapPhoto}
              className="px-4 py-1.5 rounded bg-success text-on-success text-xs font-bold flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">camera</span>
              <span>Capture Photo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopStream();
                setLiveCameraOpen(false);
              }}
              className="px-2.5 py-1.5 rounded bg-critical text-on-critical text-xs font-bold"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {photoDataUrl ? (
        <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="flex items-center gap-2.5 text-left min-w-0 group"
          >
            <img
              src={photoDataUrl}
              alt={photoFilename || label}
              className="w-16 h-12 rounded object-cover border border-light-outline-variant shrink-0 group-hover:border-accent"
            />
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold text-light-primary truncate">
                {photoFilename || 'Captured Photo'}
              </p>
              <p className="text-[11px] text-accent font-semibold">Click to preview full photo</p>
            </div>
          </button>
          {!locked && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="px-2 py-1 rounded text-xs font-bold text-critical hover:bg-critical-container shrink-0"
            >
              Remove
            </button>
          )}
        </div>
      ) : (
        <div className="rounded border border-dashed border-light-outline-variant bg-light-surface-container-low/60 px-3 py-2 text-[11px] text-light-on-surface-variant flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px]">image_not_supported</span>
          <span>No photograph captured yet.</span>
        </div>
      )}

      {zoomOpen && photoDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="max-w-lg w-full rounded-md bg-light-surface-container-lowest p-3 flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-light-primary">{photoFilename || label}</span>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="p-1 rounded hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <img src={photoDataUrl} alt={photoFilename || label} className="w-full max-h-[70vh] object-contain rounded" />
          </div>
        </div>
      )}
    </div>
  );
};
