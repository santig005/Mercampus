/**
 * Version 1 backups: ObjectIds and dates were written as plain strings.
 *
 * Only two shapes of string are in doubt, because they are the only ones
 * JSON.stringify produces for those types: 24 hex digits, and an ISO date with
 * milliseconds. Such a string is converted only when the Mongoose schema
 * declares that same type for the field. If the schema says something else, or
 * nothing, the answer is not in the backup: Schedule.startTime, for one, is a
 * String today and was an ObjectId before. Those are reported, never guessed.
 */
import mongoose from 'mongoose';

import { Order } from '@/utils/models/orderSchema';
import { Pqrs } from '@/utils/models/pqrsSchema';
import { Product } from '@/utils/models/productSchema';
import { RateLimit } from '@/utils/models/rateLimitSchema';
import { Report } from '@/utils/models/reportSchema';
import { Schedule } from '@/utils/models/scheduleSchema';
import { SellerAudit } from '@/utils/models/sellerAuditSchema';
import { Seller } from '@/utils/models/sellerSchema';
import { User } from '@/utils/models/userSchema';

const schemas = new Map(
  [Order, Pqrs, Product, RateLimit, Report, Schedule, Seller, SellerAudit, User].map(model => [
    model.collection.name,
    model.schema,
  ])
);

const SHAPES = {
  objectid: /^[0-9a-f]{24}$/,
  date: /^(\d{4}|[+-]\d{6})-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
};

const CONVERT = {
  objectid: text => new mongoose.Types.ObjectId(text),
  date: text => new Date(text),
  string: text => text,
};

export const LEGACY_TYPES = Object.keys(CONVERT);

/**
 * `types` holds the owner's answers, `{ 'collection.field': 'objectid' }`.
 * Returns the documents and, for whatever is still in doubt, how many values
 * per field. Never the values: they are personal data.
 */
export function reviveLegacyDocuments(name, documents, types = {}) {
  const schema = schemas.get(name);
  const doubts = new Map();
  const doubt = (field, looksLike) => {
    const entry = doubts.get(field) ?? { field, looksLike, count: 0 };
    entry.count += 1;
    doubts.set(field, entry);
  };

  // `keys` has a '0' per array level, which is how schema.path() goes into one.
  const revive = (value, keys) => {
    const field = [name, ...keys.filter(key => key !== '0')].join('.');
    if (Array.isArray(value)) return value.map(item => revive(item, [...keys, '0']));
    if (value && typeof value === 'object') {
      const inner = Object.keys(value);
      // What JSON.stringify leaves of a Decimal128, a DBRef or a big Long.
      if (inner.some(key => key.startsWith('$')) || ('low' in value && 'high' in value)) {
        doubt(field, 'other');
        return value;
      }
      return Object.fromEntries(inner.map(key => [key, revive(value[key], [...keys, key])]));
    }
    if (typeof value !== 'string') return value;

    const looksLike = Object.keys(SHAPES).find(shape => SHAPES[shape].test(value));
    if (!looksLike) return value;
    const declared = schema?.path(keys.join('.'))?.instance?.toLowerCase();
    const type = types[field] ?? (declared === looksLike ? declared : undefined);
    if (type !== looksLike && type !== 'string') {
      doubt(field, looksLike);
      return value;
    }
    return CONVERT[type](value);
  };

  return {
    documents: documents.map(document => revive(document, [])),
    doubts: [...doubts.values()],
  };
}

/** Version 1 saved no indexes: these are the ones the app declares today. */
export function schemaIndexes(name) {
  return (schemas.get(name)?.indexes() ?? []).map(([key, options]) => ({
    key,
    name: Object.entries(key).flat().join('_'),
    ...options,
  }));
}
