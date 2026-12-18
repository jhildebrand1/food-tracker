import React, { useEffect, useRef, useState } from 'react';
import { BrowserCodeReader, BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Camera, Upload, Search, Sparkles, Check, Square } from 'lucide-react';
import type { FoodCandidate } from '../types/models';
import { useAppState } from '../context/AppStateContext';
import { lookupBarcode } from '../services/openFoodFacts';
import { scaleMacros } from '../utils/nutrition';

export const BarcodeScanner: React.FC<{
  onSwitchToGemini: (note: string) => void;
  onLogged?: () => void;
}> = ({ onSwitchToGemini, onLogged }) => {
  const { logFoods, selectedDate } = useAppState();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [candidate, setCandidate] = useState<FoodCandidate | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [multiplier, setMultiplier] = useState(1);

  const stopCamera = () => {
    try {
      controlsRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    controlsRef.current = null;
    BrowserCodeReader.releaseAllStreams();
    setIsCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleBarcodeLookup = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    setNotFoundCode(null);
    setCandidate(null);
    setStatusMsg(`Searching Open Food Facts for ${clean}...`);
    try {
      const result = await lookupBarcode(clean);
      if (!result) {
        setNotFoundCode(clean);
        setStatusMsg(null);
      } else {
        setCandidate(result);
        setMultiplier(1);
        setStatusMsg(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Barcode lookup failed.');
      setStatusMsg(null);
    } finally {
      setLoading(false);
    }
  };

  const startCamera = async () => {
    setErrorMsg(null);
    setStatusMsg('Starting camera...');
    setNotFoundCode(null);
    setIsCameraActive(true);
    try {
      if (!readerRef.current) {
        readerRef.current = new BrowserMultiFormatReader();
      }
      // Wait a tick for video element to render
      await new Promise((r) => setTimeout(r, 50));
      if (!videoRef.current) {
        throw new Error('Camera preview failed to initialize.');
      }
      let handled = false;
      const controls = await readerRef.current.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoRef.current,
        (result) => {
          if (result && !handled) {
            handled = true;
            const code = result.getText();
            setManualCode(code);
            stopCamera();
            void handleBarcodeLookup(code);
          }
        },
      );
      controlsRef.current = controls;
      setStatusMsg('Point camera at barcode...');
    } catch (err) {
      stopCamera();
      setStatusMsg(null);
      setErrorMsg(
        err instanceof Error
          ? `${err.message} (You can also upload a barcode photo below.)`
          : 'Camera access unavailable. Try uploading a photo of the barcode.',
      );
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopCamera();
    setErrorMsg(null);
    setStatusMsg('Reading barcode from photo...');
    const objectUrl = URL.createObjectURL(file);
    try {
      if (!readerRef.current) {
        readerRef.current = new BrowserMultiFormatReader();
      }
      const result = await readerRef.current.decodeFromImageUrl(objectUrl);
      const code = result.getText();
      setManualCode(code);
      await handleBarcodeLookup(code);
    } catch {
      setStatusMsg(null);
      setErrorMsg(
        'Could not detect a clear barcode in that photo. Try a sharper angle, type the digits, or snap the nutrition label in Ask Gemini.',
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleLogCandidate = async () => {
    if (!candidate) return;
    const saved = await logFoods([{ candidate, multiplier }], selectedDate);
    if (saved) {
      setCandidate(null);
      setManualCode('');
      setMultiplier(1);
      onLogged?.();
    }
  };

  const scaled = candidate ? scaleMacros(candidate, multiplier) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="row-wrap">
        {!isCameraActive ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void startCamera()}
            style={{ flex: 1 }}
          >
            <Camera size={17} /> Open Camera Scanner
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-danger"
            onClick={stopCamera}
            style={{ flex: 1 }}
          >
            <Square size={15} /> Stop Camera
          </button>
        )}

        <label className="btn" style={{ flex: 1 }}>
          <Upload size={17} /> Barcode Photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => void handlePhotoUpload(e)}
          />
        </label>
      </div>

      {isCameraActive && (
        <video
          ref={videoRef}
          className="scanner-video"
          muted
          playsInline
          autoPlay
        />
      )}

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void handleBarcodeLookup(manualCode);
        }}
      >
        <input
          type="text"
          inputMode="numeric"
          placeholder="Or type barcode digits (e.g. 049000042566)"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          className="input tabular"
        />
        <button
          type="submit"
          className="btn"
          disabled={loading || !manualCode.trim()}
        >
          <Search size={16} /> Lookup
        </button>
      </form>

      {statusMsg && <div className="banner banner-info">{statusMsg}</div>}
      {errorMsg && <div className="banner banner-danger">{errorMsg}</div>}

      {notFoundCode && (
        <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 600 }}>
            Barcode <code>{notFoundCode}</code> was not found in Open Food Facts.
          </div>
          <div className="muted small">
            Tip: Snap a photo of the nutrition label with Ask Gemini to log it in seconds.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              onSwitchToGemini(`Barcode ${notFoundCode} — estimate from nutrition label photo:`)
            }
          >
            <Sparkles size={16} /> Estimate with Ask Gemini
          </button>
        </div>
      )}

      {candidate && scaled && (
        <div className="card" style={{ borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>
              {candidate.name}
            </div>
            <div className="small muted">
              1 serving = {candidate.servingLabel}
              {candidate.barcode ? ` · #${candidate.barcode}` : ''}
            </div>
          </div>

          <div className="row-wrap">
            <span className="small muted">Servings:</span>
            {[0.5, 1, 1.5, 2].map((mult) => (
              <button
                key={mult}
                type="button"
                className={`chip ${multiplier === mult ? 'active' : ''}`}
                onClick={() => setMultiplier(mult)}
              >
                {mult}x
              </button>
            ))}
            <input
              type="number"
              step="0.25"
              min="0.1"
              aria-label="Custom serving multiplier"
              value={multiplier}
              onChange={(e) => setMultiplier(Number(e.target.value) || 1)}
              className="input tabular"
              style={{ width: 76, minHeight: 32, padding: '4px 8px' }}
            />
          </div>

          <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
            <strong className="tabular" style={{ fontSize: '1.15rem' }}>
              {scaled.calories} kcal
            </strong>
            <div className="row-wrap">
              <span className="macro-badge tabular">P {scaled.proteinG}g</span>
              <span className="macro-badge tabular">C {scaled.carbsG}g</span>
              <span className="macro-badge tabular">F {scaled.fatG}g</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleLogCandidate()}
          >
            <Check size={17} /> Log Food
          </button>
        </div>
      )}
    </div>
  );
};
