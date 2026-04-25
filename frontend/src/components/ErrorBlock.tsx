export function ErrorBlock({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
      {message}
    </div>
  );
}
