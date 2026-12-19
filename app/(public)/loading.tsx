export default function PublicLoading() {
  return (
    <div className="min-h-screen bg-white">
      <div className="h-16 border-b border-amber-200/80 bg-white" />
      <div className="h-72 w-full bg-stone-200 animate-pulse" />
      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
        <div className="grid gap-6 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-stone-100 animate-pulse" />
          ))}
        </div>
      </main>
    </div>
  );
}
