import { useState, type FormEvent } from "react";
import { Bell, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export function EventAlertBar({
  interest,
  heading,
}: {
  interest: string;
  heading?: string;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    setBusy(true);
    const { error } = await supabase.from("newsletter_preferences").insert({
      email: email.trim().toLocaleLowerCase(),
      frequency: "weekly",
      categories: ["global-events", interest],
      active: true,
    });
    setBusy(false);

    if (error?.code === "23505") {
      setMessage("This email already has newsletter preferences saved.");
      return;
    }
    if (error) {
      setErrorMessage("We could not save your email right now. Please try again.");
      return;
    }

    setMessage("Your event interest has been saved.");
    setEmail("");
  };

  return (
    <section className="border-y border-border bg-muted/20" aria-label="Event email updates">
      <div className="container flex flex-col gap-5 py-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Bell className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-semibold">{heading || "Get event updates"}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Save your interest in this event collection to your newsletter preferences.
            </p>
          </div>
        </div>
        <form className="flex w-full max-w-xl flex-col gap-2 sm:flex-row" onSubmit={submit}>
          <Input
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            aria-label="Email for event updates"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" disabled={busy || !email.trim()} className="shrink-0">
            {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Save interest
          </Button>
        </form>
        {message ? <p className="text-sm text-muted-foreground" role="status">{message}</p> : null}
        {errorMessage ? <p className="text-sm text-destructive" role="alert">{errorMessage}</p> : null}
      </div>
    </section>
  );
}