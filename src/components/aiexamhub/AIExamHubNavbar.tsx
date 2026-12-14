import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, Search, Zap, Sparkles, LogOut, Menu } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useExamCategories, useAiQuota, FREE_DAILY_QUERIES } from "@/hooks/use-ai-exam-hub";

interface Props {
  examSlug: string;
  onSearch?: (term: string) => void;
  onMenuClick?: () => void;
  onUpgradeClick?: () => void;
}

export function AIExamHubNavbar({ examSlug, onSearch, onMenuClick, onUpgradeClick }: Props) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { data: categories } = useExamCategories();
  const { data: quota } = useAiQuota();
  const [term, setTerm] = useState("");

  const active = categories?.find((c) => c.slug === examSlug);
  const isPremium = !!quota?.isPremium;
  const left = Math.max(0, FREE_DAILY_QUERIES - (quota?.used ?? 0));
  const pct = isPremium ? 100 : (left / FREE_DAILY_QUERIES) * 100;

  return (
    <header className="sticky top-0 z-40 bg-aihub-deep text-white shadow-aihub">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-3 sm:px-5">
        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10 lg:hidden"
          onClick={onMenuClick}
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link to="/ai-exam-hub" className="flex shrink-0 items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-aihub-brand text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-[11px] text-white/60">The Bulletin Briefs</span>
            <span className="block text-sm font-bold">AI Exam Hub</span>
          </span>
        </Link>

        <Link
          to="/"
          className="hidden shrink-0 rounded-full px-2 py-1 text-xs text-white/70 hover:bg-white/10 hover:text-white lg:inline-block"
        >
          ← Main Site
        </Link>


        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/20"
            >
              <span className="max-w-[110px] truncate">{active?.name ?? "Choose exam"}</span>
              <ChevronDown className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-50 w-56 bg-popover">
            {categories?.map((c) => (
              <DropdownMenuItem key={c.id} onClick={() => navigate(`/ai-exam-hub/${c.slug}`)}>
                {c.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <form
          className="relative hidden flex-1 md:block"
          onSubmit={(e) => {
            e.preventDefault();
            onSearch?.(term);
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
          <input
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              onSearch?.(e.target.value);
            }}
            placeholder="Search chapters, formula sheets and past-year questions"
            aria-label="Search chapters, formula sheets and past year questions"
            className="h-10 w-full rounded-full border border-white/15 bg-white/10 pl-9 pr-4 text-sm text-white placeholder:text-white/50 focus:border-white/40 focus:outline-none"
          />
        </form>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onUpgradeClick}
            className="hidden items-center gap-2 rounded-full border border-white/20 bg-white/10 py-1.5 pl-1.5 pr-3 text-xs font-semibold hover:bg-white/20 sm:inline-flex"
          >
            <span
              className="grid h-7 w-7 place-items-center rounded-full"
              style={{
                background: `conic-gradient(hsl(var(--aihub-accent)) ${pct}%, hsl(0 0% 100% / 0.2) ${pct}%)`,
              }}
            >
              <span className="grid h-5 w-5 place-items-center rounded-full bg-aihub-deep">
                <Zap className="h-3 w-3 text-aihub-accent" />
              </span>
            </span>
            {isPremium ? "Unlimited AI" : `${left}/${FREE_DAILY_QUERIES} free AI solves`}
          </button>

          {user ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => signOut()}
              className="gap-1 text-white hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          ) : (
            <Button size="sm" className="bg-aihub-brand text-white hover:bg-aihub-brand-strong" onClick={() => navigate("/auth")}>
              Sign In
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

export default AIExamHubNavbar;
