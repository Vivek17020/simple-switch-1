// Writes an approved review-queue item into the real content tables.
// Enforces cycle protection: current-cycle facts are never overwritten with
// previous-cycle values, and historical cycles stay immutable.

export interface QueueItem {
  id: string;
  exam_id: string;
  slot_key: string;
  target_table: string;
  change_type: string;
  proposed: Record<string, any>;
  source_url: string | null;
  source_snippet: string | null;
  retrieved_at: string | null;
}

export function currentCycleYear(): number {
  const now = new Date();
  // Indian recruitment cycles roll over with the financial year (April).
  return now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

export async function applyApprovedItem(
  supabase: any,
  item: QueueItem,
  approvedBy: string | null
) {
  const now = new Date().toISOString();
  const proposed = item.proposed || {};
  const cycle = proposed.cycle_year ?? null;
  const active = currentCycleYear();

  if (cycle !== null && cycle < active) {
    throw new Error(
      `Refusing to write previous-cycle data (${cycle}) over the active cycle (${active}).`
    );
  }

  const provenance = {
    source_url: item.source_url,
    source_snippet: item.source_snippet?.slice(0, 1000) ?? null,
    retrieved_at: item.retrieved_at ?? now,
    verification_status: "verified",
    approved_at: now,
    approved_by: approvedBy,
  };

  if (item.target_table === "exam_resources") {
    const { error } = await supabase.from("exam_resources").upsert(
      {
        exam_id: item.exam_id,
        slot_key: item.slot_key,
        resource_type: proposed.resource_type ?? "link",
        title: proposed.title ?? "Official resource",
        url: proposed.url,
        description: proposed.description ?? null,
        cycle_year: cycle ?? active,
        display_order: proposed.display_order ?? 0,
        ...provenance,
      },
      { onConflict: "exam_id,url" }
    );
    if (error) throw error;
  } else if (item.target_table === "exam_important_dates") {
    const { data: existing } = await supabase
      .from("exam_important_dates")
      .select("id")
      .eq("exam_id", item.exam_id)
      .eq("label", proposed.label)
      .maybeSingle();

    const row = {
      exam_id: item.exam_id,
      label: proposed.label,
      event_date: proposed.event_date ?? null,
      date_text: proposed.date_text ?? null,
      status: proposed.status ?? "upcoming",
      display_order: proposed.display_order ?? 0,
    };
    const { error } = existing
      ? await supabase.from("exam_important_dates").update(row).eq("id", existing.id)
      : await supabase.from("exam_important_dates").insert(row);
    if (error) throw error;
  } else if (item.target_table === "exam_facts") {
    const { error } = await supabase.from("exam_facts").upsert(
      {
        exam_id: item.exam_id,
        slot_key: item.slot_key,
        fact_key: proposed.fact_key,
        label: proposed.label ?? null,
        value_text: proposed.value_text ?? null,
        value_json: proposed.value_json ?? null,
        unit: proposed.unit ?? null,
        cycle_year: cycle ?? active,
        display_order: proposed.display_order ?? 0,
        ...provenance,
      },
      { onConflict: "exam_id,fact_key,cycle_year" }
    );
    if (error) throw error;
  } else if (item.target_table === "exam_hub_sections") {
    const { error } = await supabase.from("exam_hub_sections").upsert(
      {
        exam_id: item.exam_id,
        section_key: item.slot_key,
        title: proposed.title ?? item.slot_key,
        content: proposed.content ?? null,
        display_order: proposed.display_order ?? 10,
        is_published: true,
      },
      { onConflict: "exam_id,section_key" }
    );
    if (error) throw error;
  } else {
    throw new Error(`Unsupported target table: ${item.target_table}`);
  }

  // Lifecycle: an approved write moves the slot to approved and stamps verification.
  await supabase.from("exam_content_status").upsert(
    {
      exam_id: item.exam_id,
      slot_key: item.slot_key,
      state: "approved",
      source: "extracted",
      last_verified_at: now,
    },
    { onConflict: "exam_id,slot_key" }
  );
}
