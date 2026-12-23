// T-194: a button that starts a request. While `busy` it cannot be pressed
// again, shows the spinner in its own colours (see `aria-busy` in main.css),
// and keeps its label underneath, so neither its width nor its accessible name
// changes.
export default function SubmitButton({
  busy = false,
  disabled = false,
  type = 'submit',
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={`btn relative ${className}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      <span className={busy ? 'opacity-0' : undefined}>{children}</span>
      {busy && (
        <span
          className='loading loading-infinity absolute inset-0 m-auto'
          aria-hidden='true'
        />
      )}
    </button>
  );
}
