import { describe, expect, it } from 'vitest';
import { IdMap } from './idMap.js';
import { SchemaIndex } from './schemaIndex.js';
import { rewriteValidators } from './rewriteValidators.js';
import {
  rewriteFieldValue,
  rewriteItemAttributes,
  stripReferenceFields,
} from './rewriteValues.js';

/** Construit un IdMap pré-rempli pour les tests. */
function mapWith(entries: Array<[Parameters<IdMap['set']>[0], string, string]>): IdMap {
  const m = new IdMap();
  for (const [kind, s, t] of entries) m.set(kind, s, t);
  return m;
}

describe('IdMap', () => {
  it('remappe et sérialise', () => {
    const m = mapWith([['item', 'A', 'a'], ['upload', 'U', 'u']]);
    expect(m.require('item', 'A')).toBe('a');
    expect(m.has('upload', 'U')).toBe(true);
    const round = IdMap.fromJSON(m.toJSON());
    expect(round.require('upload', 'U')).toBe('u');
  });

  it('lève une erreur explicite si la correspondance manque', () => {
    expect(() => new IdMap().require('item', 'X')).toThrow(/Aucune correspondance item/);
  });
});

describe('rewriteValidators', () => {
  it('remappe les item_types de tous les validators imbriqués', () => {
    const idMap = mapWith([
      ['itemType', 'T1', 'n1'],
      ['itemType', 'T2', 'n2'],
    ]);
    const validators = {
      rich_text_blocks: { item_types: ['T1', 'T2'] },
      item_item_type: { item_types: ['T1'], on_publish_with_unpublished_references_strategy: 'fail' },
      required: {},
    };
    expect(rewriteValidators(validators, idMap)).toEqual({
      rich_text_blocks: { item_types: ['n1', 'n2'] },
      item_item_type: { item_types: ['n1'], on_publish_with_unpublished_references_strategy: 'fail' },
      required: {},
    });
  });
});

describe('rewriteFieldValue', () => {
  const schema = SchemaIndex.fromFields([]);
  const idMap = mapWith([
    ['item', 'I1', 'i1'],
    ['item', 'I2', 'i2'],
    ['upload', 'U1', 'u1'],
    ['upload', 'U2', 'u2'],
  ]);

  it('remappe link / links', () => {
    expect(rewriteFieldValue('link', 'I1', schema, idMap)).toBe('i1');
    expect(rewriteFieldValue('links', ['I1', 'I2'], schema, idMap)).toEqual(['i1', 'i2']);
  });

  it('remappe file / gallery en conservant les métadonnées', () => {
    expect(rewriteFieldValue('file', { upload_id: 'U1', alt: 'x' }, schema, idMap)).toEqual({
      upload_id: 'u1',
      alt: 'x',
    });
    expect(
      rewriteFieldValue('gallery', [{ upload_id: 'U1' }, { upload_id: 'U2' }], schema, idMap),
    ).toEqual([{ upload_id: 'u1' }, { upload_id: 'u2' }]);
  });

  it('remappe l\'image SEO', () => {
    expect(rewriteFieldValue('seo', { title: 't', image: 'U2' }, schema, idMap)).toEqual({
      title: 't',
      image: 'u2',
    });
  });

  it('laisse les scalaires inchangés', () => {
    expect(rewriteFieldValue('string', 'hello', schema, idMap)).toBe('hello');
    expect(rewriteFieldValue('integer', 42, schema, idMap)).toBe(42);
  });
});

describe('rewriteItemAttributes — blocs et structured text', () => {
  // Schéma : un model "page" avec un champ modular "body" et un structured text "rich",
  // un block "hero" (image + lien), un block "cta".
  const fields = [
    { api_key: 'body', field_type: 'rich_text', localized: false, item_type: { id: 'PAGE' } },
    { api_key: 'rich', field_type: 'structured_text', localized: true, item_type: { id: 'PAGE' } },
    { api_key: 'image', field_type: 'file', localized: false, item_type: { id: 'HERO' } },
    { api_key: 'target', field_type: 'link', localized: false, item_type: { id: 'HERO' } },
    { api_key: 'label', field_type: 'string', localized: false, item_type: { id: 'CTA' } },
  ];
  const schema = SchemaIndex.fromFields(fields);
  const idMap = mapWith([
    ['itemType', 'HERO', 'hero2'],
    ['itemType', 'CTA', 'cta2'],
    ['item', 'REC', 'rec2'],
    ['upload', 'IMG', 'img2'],
  ]);

  const heroBlock = {
    type: 'item',
    id: 'b1',
    attributes: { image: { upload_id: 'IMG' }, target: 'REC' },
    relationships: { item_type: { data: { id: 'HERO', type: 'item_type' } } },
  };

  it('réécrit un bloc de modular content (upload + lien + item type)', () => {
    const out = rewriteItemAttributes({ body: [heroBlock] }, 'PAGE', schema, idMap);
    expect(out.body).toEqual([
      {
        type: 'item',
        attributes: { image: { upload_id: 'img2' }, target: 'rec2' },
        relationships: { item_type: { data: { id: 'hero2', type: 'item_type' } } },
      },
    ]);
  });

  it('réécrit un structured text localisé (block + itemLink)', () => {
    const dast = {
      en: {
        schema: 'dast',
        document: {
          type: 'root',
          children: [
            { type: 'block', item: heroBlock },
            {
              type: 'paragraph',
              children: [{ type: 'itemLink', item: 'REC', children: [{ type: 'span', value: 'x' }] }],
            },
          ],
        },
      },
    };
    const out = rewriteItemAttributes({ rich: dast }, 'PAGE', schema, idMap) as any;
    expect(out.rich.en.document.children[0].item.relationships.item_type.data.id).toBe('hero2');
    expect(out.rich.en.document.children[0].item.attributes.target).toBe('rec2');
    expect(out.rich.en.document.children[1].children[0].item).toBe('rec2');
  });
});

describe('stripReferenceFields — passe 1', () => {
  const fields = [
    { api_key: 'title', field_type: 'string', localized: false, item_type: { id: 'PAGE' } },
    { api_key: 'cover', field_type: 'file', localized: false, item_type: { id: 'PAGE' } },
    { api_key: 'rel', field_type: 'link', localized: false, item_type: { id: 'PAGE' } },
    { api_key: 'tags', field_type: 'links', localized: false, item_type: { id: 'PAGE' } },
  ];
  const schema = SchemaIndex.fromFields(fields);
  const idMap = mapWith([['upload', 'U', 'u']]);

  it('vide les liens mais réécrit déjà les uploads et garde les scalaires', () => {
    const out = stripReferenceFields(
      { title: 'Hi', cover: { upload_id: 'U' }, rel: 'SOMEREC', tags: ['A', 'B'] },
      'PAGE',
      schema,
      idMap,
    );
    expect(out).toEqual({ title: 'Hi', cover: { upload_id: 'u' }, rel: null, tags: [] });
  });
});
