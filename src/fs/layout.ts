import path from 'node:path';

/** Chemins de l'artefact d'export sur disque, dérivés d'un dossier de base. */
export interface ArtifactLayout {
  root: string;
  manifest: string;
  itemTypes: string;
  fieldsets: string;
  fields: string;
  items: string;
  uploadsMeta: string;
  /** Dossier des binaires d'assets téléchargés. */
  uploadFilesDir: string;
  /** Chemin absolu d'un binaire d'upload donné. */
  uploadFile(relative: string): string;
}

export function layoutFor(root: string): ArtifactLayout {
  const abs = path.resolve(root);
  const uploadFilesDir = path.join(abs, 'uploads', 'files');
  return {
    root: abs,
    manifest: path.join(abs, 'manifest.json'),
    itemTypes: path.join(abs, 'schema', 'item_types.json'),
    fieldsets: path.join(abs, 'schema', 'fieldsets.json'),
    fields: path.join(abs, 'schema', 'fields.json'),
    items: path.join(abs, 'items', 'items.json'),
    uploadsMeta: path.join(abs, 'uploads', 'uploads.json'),
    uploadFilesDir,
    uploadFile: (relative: string) => path.join(uploadFilesDir, relative),
  };
}
