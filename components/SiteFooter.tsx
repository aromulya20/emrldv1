interface SiteFooterProps {
  restaurantName: string;
  compact?: boolean;
}

export default function SiteFooter({
  restaurantName,
  compact = false,
}: SiteFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer
      className={`w-full text-center text-[#73827b] no-print ${
        compact ? "py-4 px-4" : "py-7 px-4 border-t border-[#e3dcd0]/75 mt-8"
      }`}
    >
      <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 text-[11px] leading-relaxed">
        <span>
          &copy; {year}{" "}
          <span className="font-semibold text-[#475650]">{restaurantName}</span>
          . All rights reserved.
        </span>
        <span className="hidden sm:inline text-[#c5bdb0]">•</span>
        <span>
          Developed by{" "}
          <span className="font-semibold text-[#0e4a38] tracking-[0.01em]">
            Aro Mulya
          </span>
        </span>
      </div>
    </footer>
  );
}
