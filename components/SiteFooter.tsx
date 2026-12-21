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
      className={`w-full text-center text-[#7a8680] no-print ${
        compact ? "py-4 px-4" : "py-6 px-4 border-t border-[#e6dfd3]/80 mt-6"
      }`}
    >
      <p className="text-[11px] leading-relaxed">
        &copy; {year} <span className="font-semibold text-[#5c6b64]">{restaurantName}</span>.
        All rights reserved.
      </p>
      <p className="text-[11px] mt-0.5">
        Developed by{" "}
        <span className="font-semibold text-[#0f4c3a]">Aro Mulya</span>
      </p>
    </footer>
  );
}
