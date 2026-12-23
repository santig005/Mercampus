// T-198: goes beside a label, not inside it, so the label's text and the
// field's accessible name stay the same; the input's `required` says it to a
// screen reader.
export default function RequiredMark() {
  return <span aria-hidden='true'>*</span>;
}
