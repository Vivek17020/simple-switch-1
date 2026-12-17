import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Database, Cloud } from "lucide-react";
import type { StorageProvider } from "@/lib/lovable-cloud-client";

interface StorageProviderSelectorProps {
  value: StorageProvider;
  onChange: (value: StorageProvider) => void;
  disabled?: boolean;
}

export function StorageProviderSelector({
  value,
  onChange,
  disabled = false,
}: StorageProviderSelectorProps) {
  return (
    <div className="space-y-3">
      <Label>Storage Provider *</Label>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as StorageProvider)}
        disabled={disabled}
        className="grid grid-cols-2 gap-4"
      >
        <label
          htmlFor="supabase"
          className={`flex flex-col items-center justify-center rounded-lg border-2 p-4 cursor-pointer transition-all ${
            value === 'supabase'
              ? 'border-primary bg-primary/5'
              : 'border-muted hover:border-muted-foreground/50'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <RadioGroupItem value="supabase" id="supabase" className="sr-only" />
          <Database className={`h-8 w-8 mb-2 ${value === 'supabase' ? 'text-primary' : 'text-muted-foreground'}`} />
          <span className={`font-medium ${value === 'supabase' ? 'text-primary' : ''}`}>
            Supabase
          </span>
          <span className="text-xs text-muted-foreground text-center mt-1">
            Original storage
          </span>
        </label>

        <label
          htmlFor="lovable_cloud"
          className={`flex flex-col items-center justify-center rounded-lg border-2 p-4 cursor-pointer transition-all ${
            value === 'lovable_cloud'
              ? 'border-purple-500 bg-purple-500/5'
              : 'border-muted hover:border-muted-foreground/50'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <RadioGroupItem value="lovable_cloud" id="lovable_cloud" className="sr-only" />
          <Cloud className={`h-8 w-8 mb-2 ${value === 'lovable_cloud' ? 'text-purple-500' : 'text-muted-foreground'}`} />
          <span className={`font-medium ${value === 'lovable_cloud' ? 'text-purple-500' : ''}`}>
            Lovable Cloud
          </span>
          <span className="text-xs text-muted-foreground text-center mt-1">
            New storage
          </span>
        </label>
      </RadioGroup>
    </div>
  );
}

// Badge component to display storage provider in tables
export function StorageProviderBadge({ provider }: { provider?: string | null }) {
  if (provider === 'lovable_cloud') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
        <Cloud className="h-3 w-3" />
        Cloud
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
      <Database className="h-3 w-3" />
      Supabase
    </span>
  );
}
