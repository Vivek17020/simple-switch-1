import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Zap, Crown, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface PaywallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PACKS = [
  {
    id: "micro",
    icon: Zap,
    title: "UPI Micro-Pack",
    price: "₹29",
    cadence: "one-time",
    headline: "Unlock 50 Extra AI Problem Solves",
    amountPaise: 2900,
    features: ["50 extra AI solves", "Step-by-step solutions", "Valid across all exams", "Instant UPI checkout"],
  },
  {
    id: "pro",
    icon: Crown,
    title: "Monthly Pro Pass",
    price: "₹299",
    cadence: "per month",
    headline: "Unlimited AI Solves + High-Reasoning Mode",
    amountPaise: 29900,
    features: ["Unlimited AI solves", "High-reasoning mode", "Private PDF tutor", "Priority responses"],
  },
];

export function PaywallModal({ open, onOpenChange }: PaywallModalProps) {
  const [loading, setLoading] = useState<string | null>(null);

  const handleBuy = async (packId: string, amountPaise: number) => {
    setLoading(packId);
    try {
      const { data, error } = await supabase.functions.invoke("create-razorpay-order", {
        body: { amount: amountPaise, currency: "INR", receipt: `aihub_${packId}_${Date.now()}` },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const order = data?.order;
      if (!order?.id) throw new Error("Could not start checkout right now.");

      const openCheckout = () => {
        const rzp = new (window as unknown as { Razorpay: new (o: unknown) => { open: () => void } }).Razorpay({
          key: order.razorpay_key,
          amount: order.amount,
          currency: order.currency,
          name: "The Bulletin Briefs — AI Exam Hub",
          description: packId === "pro" ? "Monthly Pro Pass" : "50 AI Problem Solves",
          order_id: order.id,
          theme: { color: "#4F46E5" },
          handler: () => {
            toast({ title: "Payment received", description: "Your AI solves will be credited shortly." });
            onOpenChange(false);
          },
        });
        rzp.open();
      };

      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        openCheckout();
      } else {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = openCheckout;
        script.onerror = () => toast({ title: "Checkout unavailable", description: "Please try again.", variant: "destructive" });
        document.body.appendChild(script);
      }
    } catch (e) {
      toast({
        title: "Could not start payment",
        description: e instanceof Error ? e.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl">You've used your 5 free AI solves today</DialogTitle>
          <DialogDescription>
            Keep the momentum going — pay with UPI in seconds, no card needed.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          {PACKS.map((pack) => {
            const Icon = pack.icon;
            const isPro = pack.id === "pro";
            return (
              <div
                key={pack.id}
                className={`rounded-xl border p-5 flex flex-col ${isPro ? "border-primary bg-primary/5" : "border-border"}`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-5 w-5 ${isPro ? "text-primary" : "text-accent-foreground"}`} />
                    <span className="font-semibold">{pack.title}</span>
                  </div>
                  {isPro && <Badge className="bg-accent text-accent-foreground">Best value</Badge>}
                </div>
                <div className="mb-1 flex items-baseline gap-1">
                  <span className="text-3xl font-bold">{pack.price}</span>
                  <span className="text-sm text-muted-foreground">{pack.cadence}</span>
                </div>
                <p className="text-sm text-muted-foreground mb-4">{pack.headline}</p>
                <ul className="space-y-2 mb-5 flex-1">
                  {pack.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full"
                  variant={isPro ? "default" : "outline"}
                  disabled={loading !== null}
                  onClick={() => handleBuy(pack.id, pack.amountPaise)}
                >
                  {loading === pack.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>Pay {pack.price} with UPI</>
                  )}
                </Button>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground text-center">
          Secure payments via Razorpay · UPI, cards and netbanking supported
        </p>
      </DialogContent>
    </Dialog>
  );
}

export default PaywallModal;
