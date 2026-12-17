"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, X } from "lucide-react";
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

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setErrorMsg(null);
    setStarting(true);

    const startCamera = async () => {
      try {
        const scanner = new Html5Qrcode(regionId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = scanner;

        const cameras = await Html5Qrcode.getCameras();
        if (cancelled) return;
        if (!cameras || cameras.length === 0) {
          setErrorMsg("No camera detected. You can still use a USB/Bluetooth handheld scanner in the scan box.");
          setStarting(false);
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
            void scanner
              .stop()
              .catch(() => {})
              .finally(() => {
                onScan(decodedText.trim());
              });
          },
          () => {
            /* ignore per-frame decode misses */
          },
        );
        if (!cancelled) setStarting(false);
      } catch (err) {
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
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s && s.isScanning) {
        void s.stop().catch(() => {});
      }
    };
  }, [open, regionId, onScan]);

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
            onClick={onClose}
            className="rounded-control p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        <div className="overflow-hidden rounded-control border border-divider bg-black/90">
          <div id={regionId} className="min-h-[240px] w-full" />
        </div>

        {starting && !errorMsg && (
          <p className="mt-2 text-center text-xs text-ink-muted">Starting camera…</p>
        )}
        {errorMsg && (
          <p className="mt-2 rounded-control bg-negative-soft px-3 py-2 text-xs text-negative">{errorMsg}</p>
        )}

        <div className="mt-4 flex justify-end">
          <Button type="button" variant="secondary" className="h-9 px-4 text-xs" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
