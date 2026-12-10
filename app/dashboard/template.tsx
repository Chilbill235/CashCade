/**
 * Next.js remounts a template on every navigation inside the dashboard, while
 * the layout (sidebar, header, tab bar) stays mounted. That makes this the one
 * place a page-enter animation belongs: each tab settles in without re-running
 * on live-data updates, and the shell never flickers.
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
