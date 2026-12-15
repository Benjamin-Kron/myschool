import "server-only";
import { sql } from "drizzle-orm";
import { rows, transaction } from "@/db/client";
import { activeSql } from "@/lib/data/active";
import { today } from "@/lib/calendar";

export type Payer = {
  personId: string;
  name: string;
  phone: string | null;
  email: string | null;
  language: string;
  children: { id: string; name: string; className: string | null; share: number }[];
};

/** Responsables payeurs et leurs enfants, avec la part payée pour chacun. */
export async function listPayers(q?: string): Promise<Payer[]> {
  const like = q?.trim() ? `%${q.trim()}%` : null;
  const r = await transaction((tx) =>
    rows<{ person_id: string; civility: string | null; first_name: string; last_name: string; mobile_phone: string | null; email: string | null; comm_language: string; student_id: string; first_names: string; student_last: string; class_name: string | null; share: number | null }>(
      tx.execute(sql`
        select p.id as person_id, p.civility, p.first_name, p.last_name, p.mobile_phone, p.email, p.comm_language,
               st.id as student_id, st.first_names, st.last_name as student_last, c.name as class_name, sp.payer_share_pct as share
        from student_person sp
        join person p on p.id = sp.person_id
        join student st on st.id = sp.student_id
        left join enrollment e on e.student_id = st.id and ${activeSql("e", today())}
        left join class c on c.id = e.class_id
        where sp.is_payer and sp.ends_on is null
          ${like ? sql`and (p.last_name ilike ${like} or p.first_name ilike ${like} or st.last_name ilike ${like} or st.first_names ilike ${like})` : sql``}
        order by p.last_name, p.first_name, st.first_names`),
    ),
  );
  const byPerson = new Map<string, Payer>();
  for (const x of r) {
    const p = byPerson.get(x.person_id) ?? {
      personId: x.person_id,
      name: `${x.civility ?? ""} ${x.first_name} ${x.last_name}`.trim(),
      phone: x.mobile_phone,
      email: x.email,
      language: x.comm_language,
      children: [],
    };
    p.children.push({ id: x.student_id, name: `${x.first_names} ${x.student_last}`, className: x.class_name, share: x.share ?? 100 });
    byPerson.set(x.person_id, p);
  }
  return [...byPerson.values()];
}
