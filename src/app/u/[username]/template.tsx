import { PageEnter } from "@/components/layout/page-enter";

/** Se monta de nuevo en cada navegación: anima la entrada de la pantalla. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageEnter>{children}</PageEnter>;
}
