// Stage display: no site chrome (projected on a screen in the hall).
export default function StageLayout({ children }: { children: React.ReactNode }) {
  return <main id="main" className="min-h-dvh bg-charcoal text-paper">{children}</main>;
}
