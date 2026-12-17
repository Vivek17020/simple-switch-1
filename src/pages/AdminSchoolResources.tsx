import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useSchoolResources, resourcesTable, SchoolResource } from "@/hooks/use-school-resources";
import { RESOURCE_TYPES, BOARDS } from "@/lib/school-classes";
import slugify from "@/lib/slugify";

const empty = {
  title: "", description: "", class_level: 10, board: "all", subject: "general", resource_type: "free_pdf",
  audience: "both", file_url: "", affiliate_url: "", affiliate_partner: "", image_url: "", price_inr: 0,
  is_featured: false, is_published: true, sort_order: 0,
};

export default function AdminSchoolResources() {
  const { data = [] } = useSchoolResources({ includeDrafts: true });
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<typeof empty>(empty);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof empty, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.title.trim()) return toast({ title: "Title is required", variant: "destructive" });
    setSaving(true);
    const payload = {
      ...form,
      slug: `${slugify(form.title)}-c${form.class_level}`,
      file_url: form.file_url || null, affiliate_url: form.affiliate_url || null,
      affiliate_partner: form.affiliate_partner || null, image_url: form.image_url || null,
      class_level: Number(form.class_level), price_inr: Number(form.price_inr), sort_order: Number(form.sort_order),
    };
    const { error } = editId ? await resourcesTable().update(payload).eq("id", editId) : await resourcesTable().insert(payload);
    setSaving(false);
    if (error) return toast({ title: "Save failed", description: error.message, variant: "destructive" });
    toast({ title: editId ? "Updated" : "Added" });
    setForm(empty); setEditId(null);
    qc.invalidateQueries({ queryKey: ["school-resources"] });
  };

  const edit = (r: SchoolResource) => {
    setEditId(r.id);
    setForm({ ...empty, ...r, description: r.description ?? "", file_url: r.file_url ?? "", affiliate_url: r.affiliate_url ?? "",
      affiliate_partner: r.affiliate_partner ?? "", image_url: r.image_url ?? "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this resource?")) return;
    await resourcesTable().delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["school-resources"] });
  };

  const sel = "h-10 rounded-md border border-input bg-background px-3 text-sm";

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Class 1–12 Resources</h1>
        <p className="text-muted-foreground">Add notes, PDFs, worksheets, book affiliate links and coaching offers. They appear on /students pages.</p>
      </div>

      <div className="rounded-lg border border-border p-5 grid gap-3 md:grid-cols-2">
        <Input placeholder="Title" value={form.title} onChange={(e) => set("title", e.target.value)} />
        <div className="flex gap-2">
          <select className={sel} value={form.class_level} onChange={(e) => set("class_level", e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Class {n}</option>)}
          </select>
          <select className={sel} value={form.board} onChange={(e) => set("board", e.target.value)}>
            {BOARDS.map((b) => <option key={b} value={b}>{b.toUpperCase()}</option>)}
          </select>
          <select className={sel} value={form.resource_type} onChange={(e) => set("resource_type", e.target.value)}>
            {Object.entries(RESOURCE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <Textarea className="md:col-span-2" placeholder="Short description" value={form.description} onChange={(e) => set("description", e.target.value)} />
        <Input placeholder="Subject (e.g. maths, science)" value={form.subject} onChange={(e) => set("subject", slugify(e.target.value) || "general")} />
        <select className={sel} value={form.audience} onChange={(e) => set("audience", e.target.value)}>
          <option value="both">Students & parents</option><option value="student">Students</option><option value="parent">Parents</option>
        </select>
        <Input placeholder="File / PDF link (Drive, Storage…)" value={form.file_url} onChange={(e) => set("file_url", e.target.value)} />
        <Input placeholder="Affiliate link (Amazon, coaching…)" value={form.affiliate_url} onChange={(e) => set("affiliate_url", e.target.value)} />
        <Input placeholder="Partner name (e.g. Amazon)" value={form.affiliate_partner} onChange={(e) => set("affiliate_partner", e.target.value)} />
        <Input placeholder="Image URL (optional)" value={form.image_url} onChange={(e) => set("image_url", e.target.value)} />
        <Input type="number" placeholder="Price ₹ (0 = free)" value={form.price_inr} onChange={(e) => set("price_inr", e.target.value)} />
        <Input type="number" placeholder="Sort order" value={form.sort_order} onChange={(e) => set("sort_order", e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><Switch checked={form.is_published} onCheckedChange={(v) => set("is_published", v)} /> Published</label>
        <label className="flex items-center gap-2 text-sm"><Switch checked={form.is_featured} onCheckedChange={(v) => set("is_featured", v)} /> Featured on /students</label>
        <div className="md:col-span-2 flex gap-2">
          <Button onClick={save} disabled={saving}>{editId ? "Update" : "Add resource"}</Button>
          {editId && <Button variant="outline" onClick={() => { setEditId(null); setForm(empty); }}>Cancel</Button>}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="font-semibold">{data.length} resources</h2>
        {data.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3 rounded border border-border p-3">
            <div className="min-w-0">
              <p className="font-medium truncate">{r.title}</p>
              <div className="flex gap-2 mt-1 flex-wrap">
                <Badge variant="outline">Class {r.class_level}</Badge>
                <Badge variant="secondary">{RESOURCE_TYPES[r.resource_type]}</Badge>
                {!r.is_published && <Badge variant="destructive">Draft</Badge>}
                {r.is_featured && <Badge>Featured</Badge>}
                <span className="text-xs text-muted-foreground">{r.click_count} clicks</span>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button size="sm" variant="outline" onClick={() => edit(r)}>Edit</Button>
              <Button size="sm" variant="ghost" onClick={() => remove(r.id)}>Delete</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
