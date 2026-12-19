export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-white">
      <div className="h-16 border-b border-amber-200/80 bg-white px-4 flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-stone-200 animate-pulse" />
        <div className="h-5 w-48 rounded bg-stone-200 animate-pulse" />
      </div>
      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
        <div className="h-24 rounded-2xl bg-stone-100 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-stone-100 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-stone-100 animate-pulse" />
      </main>
    </div>
  );
}
