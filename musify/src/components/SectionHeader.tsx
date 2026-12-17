import type { ReactNode } from 'react';

interface SectionHeaderProps {
  id?: string;
  title: string;
  action?: ReactNode;
}

export function SectionHeader({ id, title, action }: SectionHeaderProps) {
  return (
    <header className="section-head">
      <h2 className="section-head__title" id={id}>
        {title}
      </h2>
      {action ? <div className="section-head__action">{action}</div> : null}
    </header>
  );
}
