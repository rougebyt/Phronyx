export default function AppLoading() {
  return (
    <div className="space-y-6 max-w-7xl animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-lg bg-white/10" />
        <div className="h-4 w-72 rounded-lg bg-white/5" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-4">
            <div className="w-10 h-10 rounded-xl bg-white/5" />
            <div className="space-y-2">
              <div className="h-8 w-20 rounded bg-white/10" />
              <div className="h-4 w-28 rounded bg-white/5" />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 h-72" />
    </div>
  )
}
