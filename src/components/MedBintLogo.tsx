export const MEDBINT_LOGO_SRC = '/assets/aistudio/IMG-20261226-WA1341_bae99191.jpg';

interface MedBintLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  showSignature?: boolean;
  centered?: boolean;
}

export function MedBintLogo({
  size = 'md',
  showWordmark = true,
  showSignature = true,
  centered = true,
}: MedBintLogoProps) {
  const iconDim =
    size === 'sm'
      ? 'h-10 w-10 rounded-xl'
      : size === 'lg'
        ? 'h-20 w-20 rounded-[22px]'
        : 'h-14 w-14 rounded-2xl';
  const titleSize =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-2xl' : 'text-lg';
  const subSize = size === 'sm' ? 'text-[10px]' : 'text-xs';

  return (
    <div
      className={`flex flex-col ${centered ? 'items-center text-center' : 'items-start text-left'}`}
    >
      <img
        src={MEDBINT_LOGO_SRC}
        alt="Logo Med-bint"
        className={`${iconDim} aspect-square shrink-0 object-contain bg-[#050507] ring-1 ring-white/12 shadow-brand-glow`}
      />
      {showWordmark && (
        <span
          className={`mt-2.5 font-display ${titleSize} font-bold tracking-tight text-white`}
        >
          Med-bint
        </span>
      )}
      {showSignature && (
        <span className={`mt-0.5 ${subSize} font-medium text-white/55`}>
          par Filsproduction
        </span>
      )}
    </div>
  );
}
