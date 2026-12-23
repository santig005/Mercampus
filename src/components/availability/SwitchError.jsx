// T-205: why a switch went back, beside it. Mount it only when it failed: that
// is what makes a screen reader announce it.
export default function SwitchError({ children }) {
  return (
    <p role='alert' className='alert alert-error p-3 text-sm text-left'>
      {children}
    </p>
  );
}
