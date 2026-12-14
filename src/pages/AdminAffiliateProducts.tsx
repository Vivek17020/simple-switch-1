import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

const empty = { name: "", description: "", affiliate_url: "", image_url: "", category_id: "", price: 0, is_active: true };

export default function AdminAffiliateProducts() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState<string | null>(null);
  const set = (k: keyof typeof empty, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const { data: categories = [] } = useQuery({
    queryKey: ["aff-cats"],
    queryFn: async () => (await supabase.from("categories").select("id,name").order("name")).data ?? [],
  });
  const { data: products = [] } = useQuery({
    queryKey: ["aff-admin"],
    queryFn: async () => (await supabase.from("affiliate_products").select("*").order("created_at", { ascending: false })).data ?? [],
  });

  const save = async () => {
    if (!form.name.trim() || !form.affiliate_url.trim() || !form.category_id)
      return toast({ title: "Name, Amazon link and category are required", variant: "destructive" });
    if (!/^https:\/\/(www\.)?(amazon\.in|amzn\.to|amzn\.in)\//i.test(form.affiliate_url))
      return toast({ title: "Use an amazon.in or amzn.to link", variant: "destructive" });
    if (form.description.trim().length < 40)
      return toast({ title: "Add at least a sentence on why it's recommended (40+ chars)", variant: "destructive" });
    const payload = { ...form, image_url: form.image_url || null, price: Number(form.price) || null, currency: "INR" };
    const { error } = editId
      ? await supabase.from("affiliate_products").update(payload).eq("id", editId)
      : await supabase.from("affiliate_products").insert(payload);
    if (error) return toast({ title: "Save failed", description: error.message, variant: "destructive" });
    toast({ title: editId ? "Updated" : "Added" });
    setForm(empty); setEditId(null);
    qc.invalidateQueries({ queryKey: ["aff-admin"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    await supabase.from("affiliate_products").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["aff-admin"] });
  };

  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "—";

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Amazon Recommendations</h1>
        <p className="text-sm text-muted-foreground">
          Up to 3 active products show in a disclosed box at the end of every article in the chosen category. Auto Ads are untouched.
        </p>
      </div>
      <div className="grid gap-3 rounded-lg border p-4 md:grid-cols-2">
        <Input placeholder="Product name (e.g. Indian Polity – M. Laxmikanth, 7th ed.)" value={form.name} onChange={(e) => set("name", e.target.value)} />
        <Input placeholder="Amazon affiliate link (amazon.in / amzn.to)" value={form.affiliate_url} onChange={(e) => set("affiliate_url", e.target.value)} />
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
          <option value="">Show on articles in category…</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Input placeholder="Image URL (optional, publisher cover or SiteStripe)" value={form.image_url} onChange={(e) => set("image_url", e.target.value)} />
        <Textarea className="md:col-span-2" placeholder="Why we recommend it (shown to readers)" value={form.description} onChange={(e) => set("description", e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><Switch checked={form.is_active} onCheckedChange={(v) => set("is_active", v)} /> Active</label>
        <div className="flex gap-2 md:justify-end">
          {editId && <Button variant="outline" onClick={() => { setForm(empty); setEditId(null); }}>Cancel</Button>}
          <Button onClick={save}>{editId ? "Update" : "Add product"}</Button>
        </div>
      </div>
      <div className="divide-y rounded-lg border">
        {products.length === 0 && <p className="p-4 text-sm text-muted-foreground">No products yet.</p>}
        {products.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-4 p-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.name} {!p.is_active && <span className="text-xs text-muted-foreground">(hidden)</span>}</p>
              <p className="text-xs text-muted-foreground">{catName(p.category_id)}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { setEditId(p.id); setForm({ ...empty, name: p.name, description: p.description ?? "", affiliate_url: p.affiliate_url, image_url: p.image_url ?? "", category_id: p.category_id ?? "", price: p.price ?? 0, is_active: !!p.is_active }); }}>Edit</Button>
              <Button size="sm" variant="destructive" onClick={() => remove(p.id)}>Delete</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
