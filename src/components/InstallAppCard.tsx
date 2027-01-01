"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const subscribeNoop = () => () => {};

function getIsIosSafariSnapshot(): boolean {
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
}

export function InstallAppCard() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const isIosSafari = useSyncExternalStore(
    subscribeNoop,
    getIsIosSafariSnapshot,
    () => false
  );

  useEffect(() => {
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const nav = window.navigator as Navigator & { standalone?: boolean };

    const checkStandalone = () => {
      setIsInstalled(standaloneQuery.matches || nav.standalone === true);
    };
    checkStandalone();

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    standaloneQuery.addEventListener?.("change", checkStandalone);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
      standaloneQuery.removeEventListener?.("change", checkStandalone);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="mb-3 flex items-center gap-2.5">
        <Smartphone className="h-4 w-4 shrink-0 text-neutral-700" />
        <h2 className="text-base font-semibold text-neutral-950">Mobile App</h2>
      </div>

      {isInstalled ? (
        <p className="inline-flex items-center gap-2 text-sm font-medium text-[#0B5563]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Installed on this device.
        </p>
      ) : deferredPrompt ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-neutral-600">
            Add Orbis Tracker to your home screen for quick full-screen access.
          </p>
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            disabled={installing}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-linear-to-r from-[#06323B] to-[#0B5563] px-4 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60 sm:h-10"
          >
            <Download className="h-4 w-4 shrink-0" />
            Install App
          </button>
        </div>
      ) : isIosSafari ? (
        <div className="space-y-1.5 text-sm text-neutral-700">
          <p className="font-medium text-neutral-950">Install on iPhone / iPad:</p>
          <ol className="list-inside list-decimal space-y-1 text-neutral-600">
            <li>
              Tap <Share className="mx-0.5 inline h-3.5 w-3.5 align-text-bottom text-[#0B5563]" />{" "}
              <span className="font-medium text-neutral-900">Share</span> in Safari.
            </li>
            <li>
              Tap <span className="font-medium text-neutral-900">Add to Home Screen</span>.
            </li>
          </ol>
        </div>
      ) : (
        <p className="text-sm text-neutral-600">
          Open your browser menu and tap{" "}
          <span className="font-medium text-neutral-900">Install app</span> or{" "}
          <span className="font-medium text-neutral-900">Add to Home screen</span>.
        </p>
      )}
    </section>
  );
}
