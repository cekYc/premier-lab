/** Kendi işaretimiz: işaretlenmiş bir çubuk. Riot'a ait hiçbir görsel kullanılmaz. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="8" fill="#ffd53d" />
      <rect x="7" y="17" width="4.5" height="8" rx="1.2" fill="#15181a" />
      <rect x="13.75" y="12" width="4.5" height="13" rx="1.2" fill="#15181a" />
      <rect x="20.5" y="7" width="4.5" height="18" rx="1.2" fill="#15181a" />
    </svg>
  );
}
