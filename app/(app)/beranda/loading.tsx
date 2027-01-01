export default function BerandaLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat beranda">
      <div className="h-8 w-48 rounded-xl bg-[#F3F3F5]" />
      <div className="h-44 w-full rounded-[32px] bg-[#F3F3F5]" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="h-24 rounded-2xl bg-[#F3F3F5]" />
        <div className="h-24 rounded-2xl bg-[#F3F3F5]" />
        <div className="h-24 rounded-2xl bg-[#F3F3F5]" />
        <div className="h-24 rounded-2xl bg-[#F3F3F5]" />
      </div>
    </div>
  );
}
