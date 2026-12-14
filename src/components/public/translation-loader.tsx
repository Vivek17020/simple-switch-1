import { useTranslation, LANGUAGES } from '@/contexts/TranslationContext';

export function TranslationLoader() {
  const { isTranslating, currentLanguage } = useTranslation();

  if (!isTranslating) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-md">
      <div className="flex flex-col items-center gap-6 animate-scale-in">
        {/* TB logo fade in/out */}
        <div className="relative h-24 w-24 flex items-center justify-center">
          <img
            src="/logo.png"
            alt="The Bulletin Briefs"
            className="h-24 w-24 object-contain animate-tb-fade drop-shadow-lg"
            loading="eager"
            decoding="async"
          />
        </div>

        {/* Loading Text */}
        <div className="flex flex-col items-center gap-2">
          <p className="text-muted-foreground text-sm">
            Converting to {LANGUAGES[currentLanguage]}
          </p>
        </div>

        {/* Loading Bar */}
        <div className="w-64 h-1.5 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-gradient-primary animate-loading-bar" />
        </div>
      </div>
    </div>
  );
}
