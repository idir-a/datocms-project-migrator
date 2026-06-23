import type { Client } from '@datocms/cma-client-node';

export interface ExportedSchema {
  itemTypes: Array<Record<string, any>>;
  fieldsets: Array<Record<string, any>>;
  fields: Array<Record<string, any>>;
}

/**
 * Dump du schéma : item types, puis fieldsets et champs de chaque item type.
 * On conserve les objets bruts de la CMA pour pouvoir les recréer fidèlement.
 */
export async function exportSchema(client: Client): Promise<ExportedSchema> {
  const itemTypes = await client.itemTypes.list();

  const fieldsets: Array<Record<string, any>> = [];
  const fields: Array<Record<string, any>> = [];

  for (const itemType of itemTypes) {
    const [typeFieldsets, typeFields] = await Promise.all([
      client.fieldsets.list(itemType.id),
      client.fields.list(itemType.id),
    ]);
    fieldsets.push(...typeFieldsets);
    fields.push(...typeFields);
  }

  return { itemTypes, fieldsets, fields };
}
