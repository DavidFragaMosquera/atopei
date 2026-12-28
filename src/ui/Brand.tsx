/** Una pila de chapas con la que buscas asomando. */
export const BrandMark = ({ size = 30 }: { size?: number }) => <svg className="brand-mark" width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
  <path d="M2 2h20v4.4H2ZM2 7.4h20v4.4H2ZM2 18.2h20v4.4H2ZM2 23.6h20V28H2Z" fill="currentColor" /><path d="M8 12.8h21v4.4H8Z" fill="var(--signal)" />
</svg>
