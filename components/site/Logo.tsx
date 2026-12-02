/** Placeholder for the site logo (top right). Replace this component's contents with the real logo
    (an <svg> using currentColor adapts to light and dark studio surfaces automatically) and drop the
    dashed outline from .logo-slot in app/globals.css. */
export function Logo() {
  return (
    <svg viewBox="0 0 132 40" width="132" height="40" role="img" aria-label="Logo">
      <text x="66" y="24.5" textAnchor="middle" fontSize="10.5" letterSpacing="3.4" fill="currentColor" fillOpacity="0.72" style={{ fontFamily: 'var(--font-sans), system-ui, sans-serif', fontWeight: 500 }}>
        YOUR LOGO
      </text>
    </svg>
  );
}
