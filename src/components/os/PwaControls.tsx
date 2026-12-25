import { useEffect, useState } from 'react';
import { Download, Share, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import { HomeScreenInstallAnimation } from '../AddToHomeScreenModal';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

export function PWAInstallButton({
  variant = 'menu',
  className = '',
  onActionDone,
}: {
  variant?: 'menu' | 'header' | 'settings';
  className?: string;
  onActionDone?: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [iosStep, setIosStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (!showIOSGuide) return;
    const id = window.setInterval(() => {
      setIosStep((prev) => (((prev + 1) % 3) as 0 | 1 | 2));
    }, 2800);
    return () => window.clearInterval(id);
  }, [showIOSGuide]);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted">
          Installed on this device
        </span>
      );
    }
    return null;
  }

  if (!isInstallable && !isIOS) {
    if (variant === 'settings') {
      return (
        <span className="text-xs text-ink-muted">
          Use your browser menu (&ldquo;Install app&rdquo; or &ldquo;Add to Dock&rdquo;) to pin FORMA as a standalone app.
        </span>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onActionDone?.();
    } else if (isIOS) {
      setIosStep(0);
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'menu' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={cn(
            'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-ink-secondary hover:text-ink hover:bg-surface-muted/70 transition-colors cursor-pointer text-left',
            className
          )}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="flex-1 font-medium text-ink">
            {isIOS ? 'Add to Home Screen' : 'Install App'}
          </span>
        </button>
      ) : (
        <Button
          type="button"
          variant={variant === 'settings' ? 'default' : 'outline'}
          size="sm"
          onClick={() => void handleClick()}
          className={cn('rounded-lg gap-1.5 text-xs', className)}
        >
          {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
          <span>{isIOS ? 'Add to Home Screen' : 'Install App'}</span>
        </Button>
      )}

      <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
        <DialogContent className="max-w-sm rounded-2xl border-rule bg-surface text-ink">
          <DialogHeader>
            <DialogTitle className="font-display text-base">Install on iPhone or iPad</DialogTitle>
            <DialogDescription className="text-xs text-ink-muted">
              Pin FORMA to your home screen for full-screen focus and offline access.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <HomeScreenInstallAnimation
              step={iosStep}
              isIOS
              isDark={typeof document !== 'undefined' && document.documentElement.classList.contains('dark')}
              compact
            />
            <div className="mt-2.5 flex items-center justify-center gap-1.5">
              {[0, 1, 2].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setIosStep(idx as 0 | 1 | 2)}
                  aria-label={`Show step ${idx + 1}`}
                  className="h-5 px-1 flex items-center cursor-pointer"
                >
                  <span
                    className={cn(
                      'block h-1.5 rounded-full transition-all',
                      iosStep === idx ? 'w-5 bg-ink' : 'w-1.5 bg-rule-strong'
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
          <ol className="space-y-2 text-xs text-ink-secondary list-decimal list-inside py-1">
            <li>
              Tap the <strong className="text-ink">Share</strong> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <strong className="text-ink">Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong className="text-ink">Add</strong> in the top corner.
            </li>
          </ol>
          <DialogFooter>
            <Button
              type="button"
              size="sm"
              className="rounded-lg"
              onClick={() => {
                setShowIOSGuide(false);
                onActionDone?.();
              }}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-rule-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 text-ink-muted shrink-0" />
      <span>Offline mode — cached workspace active</span>
    </div>
  );
}
