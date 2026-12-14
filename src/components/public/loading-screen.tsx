export function LoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-6 animate-scale-in">
      <div className="relative h-24 w-24 flex items-center justify-center">
        <img
          src="/logo.png"
          alt="The Bulletin Briefs"
          className="h-24 w-24 object-contain animate-pulse drop-shadow-lg"
          loading="eager"
          decoding="async"
        />
      </div>

      <div className="flex flex-col items-center gap-2">
        <p className="text-muted-foreground text-sm">Loading TheBulletinBriefs…</p>
      </div>

      <div className="w-64 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className="h-full bg-gradient-primary animate-loading-bar" />
      </div>
    </div>
  );
}
