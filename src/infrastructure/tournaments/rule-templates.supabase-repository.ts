import type { SupabaseClient } from "@supabase/supabase-js";
import type { RulesTemplateRepository } from "@/domain/tournaments/rules";

const TABLE = "tournament_rule_templates";

interface TemplateRow {
  id: string;
  name: string;
  rules: string;
  is_default: boolean;
}

/** Con la clave de servicio: la tabla solo la toca el panel. */
export function createSupabaseRulesTemplateRepository(
  client: SupabaseClient,
): RulesTemplateRepository {
  return {
    async list() {
      const { data, error } = await client
        .from(TABLE)
        .select("id, name, rules, is_default")
        .order("is_default", { ascending: false })
        .order("name")
        .returns<TemplateRow[]>();
      if (error) throw new Error(`Could not list the rule templates: ${error.message}`);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        rules: row.rules,
        isDefault: row.is_default,
      }));
    },
    async save({ id, name, rules, isDefault }) {
      // Primero se quita la marca a la anterior: el índice solo admite una
      if (isDefault) {
        const query = client.from(TABLE).update({ is_default: false }).eq("is_default", true);
        const { error } = await (id ? query.neq("id", id) : query);
        if (error) throw new Error(`Could not clear the default template: ${error.message}`);
      }
      const row = { name, rules, is_default: isDefault, updated_at: new Date().toISOString() };
      const { error } = id
        ? await client.from(TABLE).update(row).eq("id", id)
        : await client.from(TABLE).insert(row);
      if (error) throw new Error(`Could not save the rule template: ${error.message}`);
    },
    async setDefault(id) {
      const cleared = await client
        .from(TABLE)
        .update({ is_default: false })
        .eq("is_default", true)
        .neq("id", id);
      if (cleared.error) {
        throw new Error(`Could not clear the default template: ${cleared.error.message}`);
      }
      const { error } = await client.from(TABLE).update({ is_default: true }).eq("id", id);
      if (error) throw new Error(`Could not set the default template: ${error.message}`);
    },
    async remove(id) {
      const { error } = await client.from(TABLE).delete().eq("id", id);
      if (error) throw new Error(`Could not delete the rule template: ${error.message}`);
    },
  };
}
