// T-198: the API names fields as the code does (`images.0`, `businessName`).
// A seller knows them by the label on screen. Several errors on one field
// become one line: the first is enough to act on.
export const labelFields = (fields, labels) => {
  if (!Array.isArray(fields)) return [];
  const seen = new Set();
  return fields.flatMap(({ field, message }) => {
    const label = labels[field.split('.')[0]] ?? field;
    if (seen.has(label)) return [];
    seen.add(label);
    return [{ field: label, message }];
  });
};
