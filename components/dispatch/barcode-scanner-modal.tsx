"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

const IDLE_TIMEOUT_MS = 60_000;

export function BarcodeScannerModal({
  open,
  title = "Scan Barcode with Camera",
  subtitle = "Point camera at the SecureDrive label barcode or India Post AWB barcode.",
  onScan,
  onClose,
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  onScan: (decodedText: string) => void;
  onClose: () => void;
}) {
  const reactId = useId().replace(/:/g, "");
  const regionId = `qr-reader-${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [pausedIdle, setPausedIdle] = useState(false);
  const [restartNonce, setRestartNonce] = useState(0);

  const releaseCameraHardware = useCallback(async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) {
      try {
        if (s.isScanning) await s.stop();
      } catch {
        /* ignore */
      }
      try {
        s.clear();
      } catch {
        /* ignore */
      }
    }
    if (typeof document !== "undefined") {
      const container = document.getElementById(regionId);
      container?.querySelectorAll("video").forEach((video) => {
        const stream = video.srcObject as MediaStream | null;
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
          video.srcObject = null;
        }
      });
    }
  }, [regionId]);

  useEffect(() => {
    if (!open) {
      void releaseCameraHardware();
      return;
    }

    let cancelled = false;
    setErrorMsg(null);
    setPausedIdle(false);
    setStarting(true);

    const idleTimer = setTimeout(() => {
      if (cancelled) return;
      cancelled = true;
      void releaseCameraHardware();
      setPausedIdle(true);
      setStarting(false);
    }, IDLE_TIMEOUT_MS);

    const startCamera = async () => {
      try {
        const scanner = new Html5Qrcode(regionId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = scanner;

        const cameras = await Html5Qrcode.getCameras();
        if (cancelled) {
          await releaseCameraHardware();
          return;
        }
        if (!cameras || cameras.length === 0) {
          setErrorMsg("No camera detected. You can still use a USB/Bluetooth handheld scanner in the scan box.");
          setStarting(false);
          clearTimeout(idleTimer);
          return;
        }

        const backCam =
          cameras.find((c) => /back|rear|environment/i.test(c.label)) ?? cameras[0];

        await scanner.start(
          backCam.id,
          { fps: 12, qrbox: { width: 260, height: 130 } },
          (decodedText) => {
            if (cancelled) return;
            cancelled = true;
            clearTimeout(idleTimer);
            void releaseCameraHardware().finally(() => {
              onScan(decodedText.trim());
            });
          },
          () => {
            /* ignore per-frame decode misses */
          },
        );
        if (!cancelled) setStarting(false);
        else await releaseCameraHardware();
      } catch (err) {
        clearTimeout(idleTimer);
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Could not access camera. Check browser camera permissions.",
          );
          setStarting(false);
        }
      }
    };

    const timer = setTimeout(() => {
      void startCamera();
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(idleTimer);
      void releaseCameraHardware();
    };
  }, [open, regionId, onScan, restartNonce, releaseCameraHardware]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-card border border-divider bg-surface-strong p-5 shadow-card-hover">
        <div className="mb-3 flex items-center justify-between border-b border-divider pb-3">
          <div className="flex items-center gap-2">
            <Camera size={16} className="text-ink-muted" />
            <div>
              <h3 className="text-sm font-semibold text-ink">{title}</h3>
              <p className="text-[11px] text-ink-muted">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void releaseCameraHardware();
              onClose();
            }}
            className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        <div className="overflow-hidden rounded-control border border-divider bg-black/90">
          <div id={regionId} className="min-h-[240px] w-full" />
        </div>

        {starting && !errorMsg && !pausedIdle && (
          <p className="mt-2 text-center text-xs text-ink-muted">Starting camera…</p>
        )}
        {pausedIdle && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-muted">
            <span>Camera paused after 60s inactivity to save resources.</span>
            <Button
              type="button"
              variant="primary"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => setRestartNonce((n) => n + 1)}
            >
              <RefreshCw size={12} />
              Restart Camera
            </Button>
          </div>
        )}
        {errorMsg && (
          <p className="mt-2 rounded-control bg-negative-soft px-3 py-2 text-xs text-negative">{errorMsg}</p>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            variant="secondary"
            className="h-9 px-4 text-xs"
            onClick={() => {
              void releaseCameraHardware();
              onClose();
            }}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
