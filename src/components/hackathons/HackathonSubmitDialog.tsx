import { useState, type FormEvent } from "react";
import { BadgeCheck, LoaderCircle, Plus, Send } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { indiaDateToIso, validateHackathonSubmissionSchedule } from "@/lib/hackathon-submission";

const themes = ["AI/ML", "Web3", "Full Stack", "Cloud", "Open Innovation"];
const roles = ["Student Organizer", "Campus Ambassador", "Faculty / Club Lead", "Other"];
const states = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];
const suggestedCities = ["Ahmedabad", "Bengaluru", "Bhopal", "Chandigarh", "Chennai", "Coimbatore", "Delhi", "Hyderabad", "Jaipur", "Kochi", "Kolkata", "Mohali", "Mumbai", "Pune", "Thiruvananthapuram"];

type FormValues = {
  name: string;
  email: string;
  role: string;
  title: string;
  organizer: string;
  officialUrl: string;
  mode: "online" | "in_person" | "hybrid";
  city: string;
  state: string;
  registrationDeadline: string;
  eventStartDate: string;
  eventEndDate: string;
  prizePool: string;
  selectedThemes: string[];
  brief: string;
};

const initialValues: FormValues = {
  name: "",
  email: "",
  role: "Student Organizer",
  title: "",
  organizer: "",
  officialUrl: "",
  mode: "online",
  city: "",
  state: "",
  registrationDeadline: "",
  eventStartDate: "",
  eventEndDate: "",
  prizePool: "",
  selectedThemes: [],
  brief: "",
};

export function HackathonSubmitDialog() {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<FormValues>(initialValues);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [notificationFailed, setNotificationFailed] = useState(false);

  const change = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const closeDialog = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setValues(initialValues);
      setBusy(false);
      setFormError("");
      setSaved(false);
      setNotificationFailed(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const scheduleError = validateHackathonSubmissionSchedule({
      mode: values.mode,
      city: values.city,
      state: values.state,
      registrationDeadline: values.registrationDeadline,
      eventStartDate: values.eventStartDate,
      eventEndDate: values.eventEndDate,
    });
    if (scheduleError) {
      setFormError(scheduleError);
      return;
    }

    const registrationDeadline = indiaDateToIso(values.registrationDeadline, true);
    const eventStartDate = values.eventStartDate ? indiaDateToIso(values.eventStartDate) : null;
    const eventEndDate = values.eventEndDate ? indiaDateToIso(values.eventEndDate, true) : null;
    if (!registrationDeadline || (values.eventStartDate && !eventStartDate) || (values.eventEndDate && !eventEndDate)) {
      setFormError("Check the dates and try again.");
      return;
    }

    setBusy(true);
    const submissionId = crypto.randomUUID();
    const eventData = {
      title: values.title.trim(),
      organizer_name: values.organizer.trim(),
      official_url: values.officialUrl.trim(),
      mode: values.mode,
      city: values.mode === "online" ? null : values.city.trim(),
      state: values.mode === "online" ? null : values.state,
      registration_deadline: registrationDeadline,
      event_start_date: eventStartDate,
      event_end_date: eventEndDate,
      prize_pool_inr: values.prizePool ? Number(values.prizePool) : null,
      tech_themes: values.selectedThemes,
      short_description: values.brief.trim(),
    };

    const { error } = await supabase.from("hackathon_submissions").insert({
      id: submissionId,
      submitted_by_name: values.name.trim(),
      submitted_by_email: values.email.trim(),
      submitted_by_role: values.role,
      organizer_name: values.organizer.trim(),
      official_url: values.officialUrl.trim(),
      source_url: values.officialUrl.trim(),
      event_data: eventData,
    });

    if (error) {
      setFormError("We could not save this event right now. Please try again.");
      setBusy(false);
      return;
    }

    const { data: notification, error: notificationError } = await supabase.functions.invoke("telegram-webhook", {
      body: { action: "notify_hackathon_submission", submission_id: submissionId },
    });
    setNotificationFailed(Boolean(notificationError || notification?.ok !== true));
    setSaved(true);
    setBusy(false);
  };

  return (
    <>
      <Button type="button" size="lg" onClick={() => setOpen(true)}>
        <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
        Submit an Event
      </Button>

      <Dialog open={open} onOpenChange={closeDialog}>
        <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
          {saved ? (
            <div className="py-8 text-center">
              <BadgeCheck className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
              <DialogHeader className="mt-4">
                <DialogTitle className="text-center text-2xl">Event submitted for review</DialogTitle>
                <DialogDescription className="mx-auto mt-2 max-w-md text-center">
                  Thanks for helping students discover this event. It will appear on Hackathon Radar after review.
                </DialogDescription>
              </DialogHeader>
              {notificationFailed && (
                <Alert className="mx-auto mt-6 max-w-lg text-left">
                  <AlertDescription>
                    Your event is safely in the review queue. The team’s instant alert could not be sent, but your submission was saved.
                  </AlertDescription>
                </Alert>
              )}
              <Button type="button" className="mt-6" onClick={() => closeDialog(false)}>Done</Button>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="text-2xl">Submit a hackathon</DialogTitle>
                <DialogDescription>
                  Share the official event details. Listings are reviewed before they appear publicly.
                </DialogDescription>
              </DialogHeader>

              {formError && (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <form className="space-y-7" onSubmit={submit}>
                <fieldset className="space-y-4">
                  <legend className="mb-1 text-base font-semibold">Your details</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="submitter-name">Name</Label>
                      <Input id="submitter-name" autoComplete="name" maxLength={120} required value={values.name} onChange={(event) => change("name", event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="submitter-email">Email</Label>
                      <Input id="submitter-email" type="email" autoComplete="email" maxLength={254} required value={values.email} onChange={(event) => change("email", event.target.value)} />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="submitter-role">Role</Label>
                      <Select value={values.role} onValueChange={(value) => change("role", value)}>
                        <SelectTrigger id="submitter-role"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {roles.map((role) => <SelectItem key={role} value={role}>{role}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </fieldset>

                <fieldset className="space-y-4 border-t border-border pt-5">
                  <legend className="mb-1 text-base font-semibold">Event basics</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="event-title">Hackathon title</Label>
                      <Input id="event-title" maxLength={180} required value={values.title} onChange={(event) => change("title", event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="event-organizer">Organizer / college / company</Label>
                      <Input id="event-organizer" maxLength={180} required value={values.organizer} onChange={(event) => change("organizer", event.target.value)} />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="event-official-url">Official registration link</Label>
                      <Input id="event-official-url" type="url" inputMode="url" placeholder="https://…" required value={values.officialUrl} onChange={(event) => change("officialUrl", event.target.value)} />
                    </div>
                  </div>
                </fieldset>

                <fieldset className="space-y-4 border-t border-border pt-5">
                  <legend className="mb-1 text-base font-semibold">Format and location</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="event-mode">Mode</Label>
                      <Select value={values.mode} onValueChange={(value: FormValues["mode"]) => change("mode", value)}>
                        <SelectTrigger id="event-mode"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="online">Online</SelectItem>
                          <SelectItem value="in_person">In-person</SelectItem>
                          <SelectItem value="hybrid">Hybrid</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {values.mode !== "online" && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="event-city">City</Label>
                          <Input id="event-city" list="hackathon-city-options" maxLength={120} required value={values.city} onChange={(event) => change("city", event.target.value)} />
                          <datalist id="hackathon-city-options">
                            {suggestedCities.map((city) => <option key={city} value={city} />)}
                          </datalist>
                        </div>
                        <div className="space-y-2 sm:col-start-2">
                          <Label htmlFor="event-state">State / union territory</Label>
                          <Select value={values.state} onValueChange={(value) => change("state", value)}>
                            <SelectTrigger id="event-state" aria-label="Select state or union territory"><SelectValue placeholder="Choose a state" /></SelectTrigger>
                            <SelectContent>
                              {states.map((state) => <SelectItem key={state} value={state}>{state}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </>
                    )}
                  </div>
                </fieldset>

                <fieldset className="space-y-4 border-t border-border pt-5">
                  <legend className="mb-1 text-base font-semibold">Timeline and rewards</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="registration-deadline">Registration deadline</Label>
                      <Input id="registration-deadline" type="date" required value={values.registrationDeadline} onChange={(event) => change("registrationDeadline", event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="event-prize-pool">Prize pool in INR (optional)</Label>
                      <Input id="event-prize-pool" type="number" min="0" step="1" inputMode="numeric" value={values.prizePool} onChange={(event) => change("prizePool", event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="event-start-date">Event start date</Label>
                      <Input id="event-start-date" type="date" value={values.eventStartDate} onChange={(event) => change("eventStartDate", event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="event-end-date">Event end date</Label>
                      <Input id="event-end-date" type="date" value={values.eventEndDate} onChange={(event) => change("eventEndDate", event.target.value)} />
                    </div>
                    <p className="text-xs text-muted-foreground sm:col-span-2">Add at least one event date. Dates are recorded in India Standard Time.</p>
                  </div>
                </fieldset>

                <fieldset className="space-y-4 border-t border-border pt-5">
                  <legend className="mb-1 text-base font-semibold">Themes and event brief</legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-3">
                    {themes.map((theme) => {
                      const id = `theme-${theme.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
                      const checked = values.selectedThemes.includes(theme);
                      return (
                        <div key={theme} className="flex items-center gap-2">
                          <Checkbox
                            id={id}
                            checked={checked}
                            onCheckedChange={(isChecked) => change("selectedThemes", isChecked
                              ? [...values.selectedThemes, theme]
                              : values.selectedThemes.filter((item) => item !== theme))}
                          />
                          <Label htmlFor={id} className="cursor-pointer">{theme}</Label>
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="event-brief">Short event brief</Label>
                    <Textarea id="event-brief" maxLength={1200} minLength={20} required rows={4} value={values.brief} onChange={(event) => change("brief", event.target.value)} placeholder="What will participants build, and who can take part?" />
                    <p className="text-right text-xs text-muted-foreground">{values.brief.length}/1,200</p>
                  </div>
                </fieldset>

                <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" disabled={busy} onClick={() => closeDialog(false)}>Cancel</Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="mr-2 h-4 w-4" aria-hidden="true" />}
                    {busy ? "Sending…" : "Send for review"}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}