export function Stub({ title, children }: { title: string; children: React.ReactNode }) {
  return (<><div className="page-head"><div><h1>{title}</h1></div></div><div className="notice" role="status">{children}</div></>);
}
