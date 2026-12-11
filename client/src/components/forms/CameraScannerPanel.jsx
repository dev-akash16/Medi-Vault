import React, { useState, useRef, useEffect } from 'react';
import Button from '../common/Button';
import api from '../../services/api';
import { showActionToast } from '../../utils/notifyToast';
import {
  Camera,
  Sparkles,
  FileText,
  Pill,
  RefreshCw,
  X,
  ImagePlus,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

/**
 * Compress an image Blob/File or Canvas into a lightweight JPEG base64 + File
 * so mobile/webcam scans upload and OCR quickly via Gemini Vision.
 */
const compressImageToJpeg = (sourceImg, fileName = 'scanned-record.jpg') => {
  const maxWidth = 1400;
  const srcW = sourceImg.videoWidth || sourceImg.width;
  const srcH = sourceImg.videoHeight || sourceImg.height;
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sourceImg, 0, 0, w, h);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        const file = new File([blob], fileName, { type: 'image/jpeg' });
        resolve({ file, dataUrl });
      },
      'image/jpeg',
      0.86
    );
  });
};

export const CameraScannerPanel = ({ onScanComplete, defaultExpanded = false }) => {
  const [isCameraOpen, setIsCameraOpen] = useState(defaultExpanded);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanMeta, setScanMeta] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (defaultExpanded) {
      startCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultExpanded]);

  const startCamera = async () => {
    setCameraError('');
    setIsCameraOpen(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera unavailable in this browser. Use "Choose / Take Photo" instead.');
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
      }
    } catch (err) {
      setCameraError('Camera permission denied or no camera found. Use "Choose / Take Photo" below.');
    }
  };

  const runAiScan = async (file, dataUrl) => {
    setPreviewUrl(dataUrl);
    setScanning(true);
    setScanMeta(null);

    try {
      const res = await api.post('/ai/scan-document', {
        imageBase64: dataUrl,
        mimeType: 'image/jpeg',
        fileName: file.name,
      });

      if (res.data.success) {
        const resultPayload = res.data.data;
        setScanMeta(resultPayload);

        if (onScanComplete) {
          onScanComplete({
            file,
            previewUrl: dataUrl,
            scanResult: resultPayload.scanResult,
            generatedByGemini: resultPayload.generatedByGemini,
          });
        }

        const hw = resultPayload.scanResult?.handwritingDetected;
        showActionToast({
          title: hw ? 'Handwriting Auto-Detected' : 'Report Scanned & Auto-Filled',
          message: hw
            ? `Extracted handwritten text & ${resultPayload.scanResult?.extractedMedicines?.length || 0} medicine(s) automatically.`
            : `Scanned "${resultPayload.scanResult?.title}" and filled form details.`,
          variant: 'success',
        });
      }
    } catch (err) {
      showActionToast({
        title: 'Scan Error',
        message: err.response?.data?.message || 'Could not scan document; image still attached.',
        variant: 'error',
      });
      if (onScanComplete) {
        onScanComplete({ file, previewUrl: dataUrl, scanResult: null, generatedByGemini: false });
      }
    } finally {
      setScanning(false);
    }
  };

  const handleCapturePhoto = async () => {
    if (!videoRef.current || !cameraReady) return;
    const { file, dataUrl } = await compressImageToJpeg(
      videoRef.current,
      `medivault-scan-${Date.now()}.jpg`
    );
    stopCamera();
    setIsCameraOpen(false);
    await runAiScan(file, dataUrl);
  };

  const handlePhotoUpload = async (e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    stopCamera();
    setIsCameraOpen(false);

    if (rawFile.type === 'application/pdf') {
      const reader = new FileReader();
      reader.onload = async () => {
        await runAiScan(rawFile, reader.result);
      };
      reader.readAsDataURL(rawFile);
      return;
    }

    const img = new Image();
    const objectUrl = URL.createObjectURL(rawFile);
    img.onload = async () => {
      const { file, dataUrl } = await compressImageToJpeg(img, rawFile.name.replace(/\.[^.]+$/, '.jpg'));
      URL.revokeObjectURL(objectUrl);
      await runAiScan(file, dataUrl);
    };
    img.src = objectUrl;
  };

  const detected = scanMeta?.scanResult;

  return (
    <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50/70 via-white to-emerald-50/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-medivault-800 text-white flex items-center justify-center shrink-0">
            <Camera className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              Smart Camera Scanner & Handwriting OCR
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800">
                <Sparkles className="w-2.5 h-2.5" /> Gemini Vision
              </span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Scan printed lab reports or handwritten doctor prescriptions via camera to auto-fill details.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isCameraOpen ? (
            <Button type="button" variant="primary" size="sm" icon={Camera} onClick={startCamera}>
              Open Camera
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={X}
              onClick={() => {
                stopCamera();
                setIsCameraOpen(false);
              }}
            >
              Close Camera
            </Button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={ImagePlus}
            onClick={() => fileInputRef.current?.click()}
          >
            Scan Photo / Gallery
          </Button>
        </div>
      </div>

      {/* Live Camera Viewfinder */}
      {isCameraOpen && (
        <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 relative">
          {cameraError ? (
            <div className="p-6 text-center text-xs text-amber-300 space-y-2">
              <p>{cameraError}</p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={ImagePlus}
                onClick={() => fileInputRef.current?.click()}
              >
                Use Mobile Camera / Upload Photo
              </Button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-64 object-cover bg-slate-950"
              />
              <div className="p-3 bg-slate-900/95 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-300">
                  Hold report or handwritten prescription steady in frame
                </span>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={Camera}
                  disabled={!cameraReady || scanning}
                  onClick={handleCapturePhoto}
                >
                  Capture & Auto-Detect
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Scanning Loading State */}
      {scanning && (
        <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-cyan-200 text-xs text-slate-700">
          <Loader2 className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
          <span>Analyzing scanned document & auto-detecting handwriting with Google Gemini Vision...</span>
        </div>
      )}

      {/* Extracted Preview & Handwriting Detection Card */}
      {!scanning && detected && (
        <div className="p-3.5 bg-white rounded-xl border border-emerald-200 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                <CheckCircle2 className="w-3 h-3" /> {detected.documentType}
              </span>
              {detected.handwritingDetected && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                  Handwriting Auto-Detected
                </span>
              )}
              <span className="text-[10px] text-slate-400">
                Confidence: <strong>{detected.confidence}</strong>
              </span>
            </div>

            {previewUrl && (
              <button
                type="button"
                onClick={startCamera}
                className="text-[11px] text-medivault-700 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Re-scan
              </button>
            )}
          </div>

          {detected.transcribedText && (
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                <FileText className="w-3 h-3" /> Auto-Detected Text / Handwriting
              </div>
              <p className="text-[11px] text-slate-800 whitespace-pre-line max-h-24 overflow-y-auto">
                {detected.transcribedText}
              </p>
            </div>
          )}

          {detected.extractedMedicines?.length > 0 && (
            <div className="p-2.5 bg-cyan-50/70 rounded-lg border border-cyan-200 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-800 flex items-center gap-1">
                <Pill className="w-3 h-3" /> Extracted Handwritten Medicines ({detected.extractedMedicines.length})
              </div>
              <ul className="space-y-1 text-[11px] text-slate-800">
                {detected.extractedMedicines.map((med, i) => (
                  <li key={i}>
                    <strong>{med.name}</strong>
                    {med.dosage ? ` — ${med.dosage}` : ''}
                    {med.frequency ? `, ${med.frequency}` : ''}
                    {med.duration ? ` (${med.duration})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CameraScannerPanel;
