import React, { useState, useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";
import {
  Calendar,
  MapPin,
  BookOpen,
  Users,
  History,
  Lock,
  Unlock,
  CheckCircle2,
  Circle,
  Phone,
  Search,
  Navigation,
  Home,
  Plus,
  Trash2,
  Edit3,
  Clock,
  ChevronDown,
  ChevronUp,
  LogOut,
  Download,
} from "lucide-react";
function formatTanggalJawa(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const tgl = new Date(Date.UTC(y, m - 1, d));
  const hariList = ["Ahad", "Senin", "Selasa", "Rabu", "Kamis", "Jum'at", "Sabtu"];
  const pasaranList = ["Legi", "Pahing", "Pon", "Wage", "Kliwon"];
  const bulanList = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  const refUtc = Date.UTC(1970, 0, 1); // 1 Jan 1970 = Kamis Wage (index pasaran 3)
  const selisihHari = Math.floor((tgl.getTime() - refUtc) / 86400000);
  const hari = hariList[tgl.getUTCDay()];
  const pasaran = pasaranList[(((selisihHari + 3) % 5) + 5) % 5];
  return `${hari} ${pasaran}, ${d} ${bulanList[m - 1]} ${y}`;
}

type TabType = "utama" | "personalia" | "riwayat" | "admin";

type PendingAbsen = {
  pertemuan_id: Id<"pertemuan">;
  personalia_id: Id<"personalia">;
};
const DAFTAR_RUNDOWN = [
  { no: 1, judul: "Mulai Acara" },
  { no: 2, judul: "Syawir Fathul Qorib" },
  { no: 3, judul: "Tahlil" },
  { no: 4, judul: "Pengajian Inti (Al-Hujaj Al-Qath'iyyah)" },
  { no: 5, judul: "Doa" },
  { no: 6, judul: "Pengumuman" },
  { no: 7, judul: "Ramah Tamah" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>("utama");
  const [isAdmin, setIsAdmin] = useState(() => {
    return localStorage.getItem("pphm_admin_login") === "true";
  });
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [cachedData, setCachedData] = useState<any>(() => {
    try {
      const saved = localStorage.getItem("pphm_cache_utama");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [pendingQueue, setPendingQueue] = useState<PendingAbsen[]>(() => {
    try {
      const saved = localStorage.getItem("pphm_pending_absen");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
    if (isStandalone) return;

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const serverData = useQuery(api.rutinan.getDataUtama);
  const toggleHadirMutation = useMutation(api.rutinan.toggleKehadiran);
    // Simpan cache data terbaru ke localStorage setiap kali online & menerima data
  useEffect(() => {
    if (serverData !== undefined) {
      setCachedData(serverData);
      try {
        localStorage.setItem("pphm_cache_utama", JSON.stringify(serverData));
      } catch {}
    }
  }, [serverData]);

  // Pantau status koneksi internet (Online / Offline)
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Simpan antrean offline ke localStorage
  const updateQueue = (newQueue: PendingAbsen[]) => {
    setPendingQueue(newQueue);
    try {
      localStorage.setItem("pphm_pending_absen", JSON.stringify(newQueue));
    } catch {}
  };

  // Sinkronisasi otomatis saat kembali online
  useEffect(() => {
    if (!isOnline || pendingQueue.length === 0 || isSyncing) return;

    let cancelled = false;
    const syncNow = async () => {
      setIsSyncing(true);
      const sisa = [...pendingQueue];
      while (sisa.length > 0 && navigator.onLine && !cancelled) {
        const item = sisa[0];
        try {
          await toggleHadirMutation({
            pertemuan_id: item.pertemuan_id,
            personalia_id: item.personalia_id,
          });
          sisa.shift();
          updateQueue([...sisa]);
        } catch {
          break;
        }
      }
      if (!cancelled) setIsSyncing(false);
    };

    syncNow();
    return () => {
      cancelled = true;
    };
  }, [isOnline, pendingQueue.length]);

  const handleSetAdmin = (status: boolean) => {
    if (status) {
      localStorage.setItem("pphm_admin_login", "true");
    } else {
      localStorage.removeItem("pphm_admin_login");
    }
    setIsAdmin(status);
  };

  // Fungsi klik absen (langsung jalan baik online maupun offline)
  const handleToggleHadir = async (
    pertemuanId: Id<"pertemuan">,
    personaliaId: Id<"personalia">
  ) => {
    if (isOnline && pendingQueue.length === 0) {
      try {
        await toggleHadirMutation({
          pertemuan_id: pertemuanId,
          personalia_id: personaliaId,
        });
        return;
      } catch {
        // Jika gagal karena sinyal putus mendadak, lanjut masuk antrean offline
      }
    }

    // Jika antrean sudah punya item sama yang belum terkirim, batalkan (toggle balik)
    const idxAda = pendingQueue.findIndex(
      (q) => q.pertemuan_id === pertemuanId && q.personalia_id === personaliaId
    );
    if (idxAda !== -1) {
      const baru = [...pendingQueue];
      baru.splice(idxAda, 1);
      updateQueue(baru);
    } else {
      updateQueue([...pendingQueue, { pertemuan_id: pertemuanId, personalia_id: personaliaId }]);
    }
  };

  const activeData = serverData !== undefined ? serverData : cachedData;

  if (!activeData) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50 text-emerald-800 p-6">
        <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="font-medium text-sm">Memuat Data Rutinan PPHM...</p>
      </div>
    );
  }

  const { pertemuanAktif, riwayatPertemuan, personalia, hadirAktifIds } = activeData;

  // Gabungkan daftar hadir dari server dengan antrean offline yang sedang menunggu sinyal
  const efektifHadirSet = new Set<string>(hadirAktifIds || []);
  if (pertemuanAktif) {
    for (const q of pendingQueue) {
      if (q.pertemuan_id === pertemuanAktif._id) {
        if (efektifHadirSet.has(q.personalia_id)) {
          efektifHadirSet.delete(q.personalia_id);
        } else {
          efektifHadirSet.add(q.personalia_id);
        }
      }
    }
  }
  const anggotaHadirAktif = personalia.filter((p: any) => efektifHadirSet.has(p._id));
  const efektifHadirIds = anggotaHadirAktif.map((p: any) => p._id);

  return (
    <div className="min-h-screen bg-stone-100 pb-24 max-w-2xl mx-auto shadow-sm">
            <header className="bg-emerald-900 text-white px-4 pt-5 pb-7 rounded-b-3xl shadow-md">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/IMG-20261218-WA0054.jpg"
              alt="Logo Sunan Giri"
              className="w-12 h-12 rounded-2xl bg-white p-1 object-contain shadow shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="inline-block text-[10px] font-semibold tracking-wider uppercase bg-emerald-800 text-emerald-200 px-2 py-0.5 rounded-full">
                  Selapanan Jum'at Wage
                </span>

                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    isOnline
                      ? "bg-emerald-950/70 text-emerald-300 border border-emerald-600/50"
                      : "bg-rose-600 text-white animate-pulse"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isOnline ? "bg-emerald-400" : "bg-white"
                    }`}
                  />
                  {isOnline ? "Online" : "Offline"}
                </span>

                {pendingQueue.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-400 text-stone-950 px-2 py-0.5 rounded-full">
                    {isSyncing
                      ? `Sync (${pendingQueue.length})...`
                      : `Antrean: ${pendingQueue.length}`}
                  </span>
                )}
              </div>

              <h1 className="text-base sm:text-lg font-bold leading-tight truncate">
                Rutinan Alumni Pengurus
              </h1>
              <p className="text-emerald-200 text-[11px] truncate">
                PPHM Asrama TK Al-Qur'an Sunan Giri Ngunut
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {installPrompt && (
              <button
                onClick={handleInstallClick}
                className="flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-xs px-2.5 py-2 rounded-xl shadow transition active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install App</span>
              </button>
            )}

            <button
              onClick={() => setActiveTab("admin")}
              className={`p-2.5 rounded-xl border transition ${
                isAdmin
                  ? "bg-amber-500 border-amber-400 text-stone-950"
                  : "bg-emerald-800/80 border-emerald-700 text-emerald-100 hover:bg-emerald-700"
              }`}
              title="Panel Admin"
            >
              {isAdmin ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 -mt-4 space-y-4">
        {activeTab === "utama" && (
          <TabUtama
            pertemuan={pertemuanAktif}
            anggotaHadir={anggotaHadirAktif}
          />
        )}

        {activeTab === "personalia" && (
          <TabPersonalia personalia={personalia} />
        )}

        {activeTab === "riwayat" && (
          <TabRiwayat riwayat={riwayatPertemuan} />
        )}

        {activeTab === "admin" && (
          <TabAdmin
            isAdmin={isAdmin}
            setIsAdmin={handleSetAdmin}
            pertemuanAktif={pertemuanAktif}
            riwayatPertemuan={riwayatPertemuan}
            personalia={personalia}
            hadirIds={efektifHadirIds}
            onToggleHadir={handleToggleHadir}
          />
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 max-w-2xl mx-auto bg-white border-t border-stone-200 px-2 py-2 flex justify-around items-center z-40 shadow-lg">
        <NavBtn
          active={activeTab === "utama"}
          onClick={() => setActiveTab("utama")}
          icon={<Home className="w-5 h-5" />}
          label="Rutinan"
        />
        <NavBtn
          active={activeTab === "personalia"}
          onClick={() => setActiveTab("personalia")}
          icon={<Users className="w-5 h-5" />}
          label="Personalia"
        />
        <NavBtn
          active={activeTab === "riwayat"}
          onClick={() => setActiveTab("riwayat")}
          icon={<History className="w-5 h-5" />}
          label="Riwayat"
        />
        <NavBtn
          active={activeTab === "admin"}
          onClick={() => setActiveTab("admin")}
          icon={isAdmin ? <Unlock className="w-5 h-5 text-amber-600" /> : <Lock className="w-5 h-5" />}
          label="Admin"
        />
      </nav>
    </div>
  );
}

function NavBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition ${
        active ? "text-emerald-800 bg-emerald-50 font-semibold" : "text-stone-500 hover:text-stone-800"
      }`}
    >
      {icon}
      <span className="text-[11px]">{label}</span>
    </button>
  );
}
function TabUtama({ pertemuan, anggotaHadir }: { pertemuan: any; anggotaHadir: any[] }) {
    const [bukaMaqro, setBukaMaqro] = useState(true);
  const [bukaRundown, setBukaRundown] = useState(true);
  const [bukaHadir, setBukaHadir] = useState(false);
  if (!pertemuan) {
    return (
      <div className="bg-white rounded-2xl p-6 text-center shadow-sm border border-stone-200">
        <p className="text-stone-600 text-sm">
          Belum ada jadwal pertemuan aktif. Silakan masuk ke menu <b>Admin</b> untuk membuat jadwal pertama.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-stone-200">
        <div className="p-4 border-b border-stone-100">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold text-xs uppercase tracking-wide mb-1">
            <Calendar className="w-4 h-4" />
            <span>Jadwal Pertemuan</span>
          </div>
          <h2 className="text-lg font-bold text-stone-900">{pertemuan.tanggal}</h2>
          <div className="flex items-center gap-1.5 text-stone-600 text-sm mt-1">
            <Clock className="w-4 h-4 text-emerald-600" />
            <span>Pukul {pertemuan.waktu}</span>
          </div>
        </div>

              <div className="bg-peta-motif p-5 text-white relative overflow-hidden">
          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="space-y-1.5 flex-1">
              <span className="inline-flex items-center gap-1 text-[11px] bg-amber-400 text-stone-950 font-bold px-2.5 py-0.5 rounded-full">
                <MapPin className="w-3 h-3" /> Lokasi Tuan Rumah
              </span>
              <h3 className="text-lg font-bold leading-snug">{pertemuan.tuan_rumah}</h3>
              <p className="text-emerald-100 text-xs leading-relaxed">{pertemuan.alamat}</p>
            </div>

            <a
              href={pertemuan.link_maps || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 relative flex flex-col items-center justify-center w-24 h-24 rounded-2xl bg-emerald-800/95 hover:bg-emerald-700 border-2 border-amber-400/80 shadow-lg transition active:scale-95"
            >
              <div className="absolute -top-2.5 -right-2.5 bg-rose-500 text-white p-1.5 rounded-full shadow-md animate-bounce">
                <MapPin className="w-3.5 h-3.5" />
              </div>
              <Home className="w-9 h-9 text-amber-300" />
              <span className="text-[11px] font-bold text-white mt-1 tracking-tight">
                Map Lokasi
              </span>
            </a>
          </div>
        </div>
      </div>

           {/* KARTU MAQRO' (BISA DILIPAT v) */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-200 space-y-3">
        <button
          type="button"
          onClick={() => setBukaMaqro(!bukaMaqro)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>Maqro' yang Akan Dibaca (Mulai Bacaan)</span>
          </div>
          {bukaMaqro ? (
            <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
          )}
        </button>

        {bukaMaqro && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
              <p className="text-[11px] font-semibold uppercase text-emerald-700">
                1. Al-Hujaj Al-Qath'iyyah
              </p>
              <p
                dir="auto"
                className="text-base font-bold text-stone-900 mt-1.5 leading-relaxed"
              >
                {pertemuan.maqro_hujaj || "-"}
              </p>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3">
              <p className="text-[11px] font-semibold uppercase text-amber-800">
                2. Fathul Qorib
              </p>
              <p
                dir="auto"
                className="text-base font-bold text-stone-900 mt-1.5 leading-relaxed"
              >
                {pertemuan.maqro_fathul_qorib || "-"}
              </p>
            </div>
          </div>
        )}
      </div>

            {/* KARTU RANGKAIAN ACARA LIVE (DI ATAS DAFTAR HADIR + BISA DILIPAT v) */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-200 space-y-3">
        <button
          type="button"
          onClick={() => setBukaRundown(!bukaRundown)}
          className="w-full flex items-center justify-between text-left gap-2"
        >
          <h3 className="text-sm font-bold text-stone-800">Rangkaian Acara</h3>
          <div className="flex items-center gap-2 shrink-0">
            {(() => {
              const tahap = pertemuan.acara_berlangsung ?? 0;
              if (tahap === 0) {
                return (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600">
                    Belum Dimulai
                  </span>
                );
              }
              if (tahap >= 8) {
                return (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Acara Selesai
                  </span>
                );
              }
              return (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 animate-pulse">
                  ● Sedang Berlangsung
                </span>
              );
            })()}
            {bukaRundown ? (
              <ChevronUp className="w-4 h-4 text-stone-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-stone-500" />
            )}
          </div>
        </button>

        {bukaRundown && (
          <div className="space-y-2 pt-1">
            {DAFTAR_RUNDOWN.map((item) => {
              const aktifTahap = pertemuan.acara_berlangsung ?? 0;
              const daftarSkip: number[] = pertemuan.acara_skip ?? [];
              const sedangBerlangsung = aktifTahap === item.no;
              const isSkipped = daftarSkip.includes(item.no);
              const sudahSelesai = !isSkipped && aktifTahap > item.no;

              return (
                <div
                  key={item.no}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border transition-all ${
                    isSkipped
                      ? "bg-stone-50/50 border-stone-200/80 opacity-60"
                      : sedangBerlangsung
                      ? "bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30"
                      : sudahSelesai
                      ? "bg-stone-50/70 border-stone-200 opacity-75"
                      : "bg-white border-stone-200"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        isSkipped
                          ? "bg-amber-100 text-amber-800"
                          : sedangBerlangsung
                          ? "bg-emerald-700 text-white"
                          : sudahSelesai
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {isSkipped ? "—" : sudahSelesai ? "✓" : item.no}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        isSkipped
                          ? "text-stone-400 line-through"
                          : sedangBerlangsung
                          ? "text-emerald-950 font-bold"
                          : sudahSelesai
                          ? "text-stone-500 line-through"
                          : "text-stone-800"
                      }`}
                    >
                      {item.judul}
                    </span>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isSkipped
                        ? "bg-amber-100 text-amber-800"
                        : sedangBerlangsung
                        ? "bg-emerald-700 text-white"
                        : sudahSelesai
                        ? "bg-stone-200 text-stone-600"
                        : "bg-stone-100 text-stone-500"
                    }`}
                  >
                    {isSkipped ? "Dilewati" : sedangBerlangsung ? "Berlangsung" : sudahSelesai ? "Selesai" : "Berikutnya"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* KARTU SUDAH HADIR DI LOKASI (DEFAULT TERTUTUP + BISA DIBUKA v) */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-200">
        <button
          type="button"
          onClick={() => setBukaHadir(!bukaHadir)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Sudah Hadir di Lokasi</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full">
              {anggotaHadir.length} Orang
            </span>
            {bukaHadir ? (
              <ChevronUp className="w-4 h-4 text-stone-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-stone-500" />
            )}
          </div>
        </button>

        {bukaHadir && (
          <div className="mt-3">
            {anggotaHadir.length === 0 ? (
              <p className="text-xs text-stone-500 text-center py-4 bg-stone-50 rounded-xl">
                Belum ada yang dicentang hadir pada pertemuan ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {anggotaHadir.map((orang, idx) => (
                  <div
                    key={orang._id}
                    className="flex items-center justify-between bg-stone-50 px-3 py-2 rounded-xl border border-stone-200/80"
                  >
                    <span className="text-xs font-semibold text-stone-800">
                      {idx + 1}. {orang.nama}
                    </span>
                    <span className="text-[11px] text-stone-500">{orang.alamat}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TabPersonalia({ personalia }: { personalia: any[] }) {
  const [cari, setCari] = useState("");

  const filtered = personalia.filter(
    (p) =>
      p.nama.toLowerCase().includes(cari.toLowerCase()) ||
      p.alamat.toLowerCase().includes(cari.toLowerCase()) ||
      p.tahun_pulang.toLowerCase().includes(cari.toLowerCase())
  );

  const formatWa = (no: string) => {
    const bersih = no.replace(/\D/g, "");
    if (bersih.startsWith("0")) return "62" + bersih.slice(1);
    return bersih;
  };

  return (
    <div className="space-y-3">
      <div className="bg-white p-3 rounded-2xl shadow-sm border border-stone-200">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Cari nama, alamat, atau tahun pulang..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-emerald-600"
          />
        </div>
        <p className="text-[11px] text-stone-500 mt-2 px-1">
          Total Personalia: <b>{filtered.length}</b> alumni
        </p>
      </div>

      <div className="space-y-2.5">
        {filtered.map((p) => (
          <div
            key={p._id}
            className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 flex items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <h3 className="font-bold text-stone-900 text-sm">{p.nama}</h3>
              <p className="text-xs text-stone-600">{p.alamat}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                <span className="text-[11px] bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md">
                  Tahun Masuk: <b>{p.lulus_mhm || "-"}</b>
                </span>
                <span className="text-[11px] bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md">
                  Tahun Pulang: <b>{p.tahun_pulang || "-"}</b>
                </span>
              </div>
            </div>

            {p.no_wa && (
              <a
               href={["https:", "", "wa.me", formatWa(p.no_wa)].join("/")}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 flex flex-col items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2.5 rounded-xl text-xs font-semibold gap-1 shadow-sm"
              >
                <Phone className="w-4 h-4" />
                <span>WA</span>
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function TabRiwayat({ riwayat }: { riwayat: any[] }) {
  const [bukaId, setBukaId] = useState<Id<"pertemuan"> | null>(null);

  if (riwayat.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-6 text-center shadow-sm border border-stone-200">
        <p className="text-stone-500 text-sm">Belum ada arsip riwayat pertemuan sebelumnya.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {riwayat.map((item) => {
        const isOpen = bukaId === item._id;
        return (
          <div
            key={item._id}
            className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden"
          >
            <button
              onClick={() => setBukaId(isOpen ? null : item._id)}
              className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-stone-50"
            >
              <div>
                <p className="text-xs font-semibold text-emerald-700">{item.tanggal}</p>
                <h3 className="font-bold text-stone-900 text-sm mt-0.5">
                  Tempat: {item.tuan_rumah}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">{item.alamat}</p>
              </div>
              {isOpen ? (
                <ChevronUp className="w-5 h-5 text-stone-400 shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-stone-400 shrink-0" />
              )}
            </button>

            {isOpen && <DetailRiwayatHadir pertemuan={item} />}
          </div>
        );
      })}
    </div>
  );
}

function DetailRiwayatHadir({ pertemuan }: { pertemuan: any }) {
  const daftarHadir = useQuery(api.rutinan.getHadirByPertemuan, {
    pertemuan_id: pertemuan._id,
  });

  return (
    <div className="px-4 pb-4 pt-2 border-t border-stone-100 bg-stone-50/60 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div className="bg-white p-2.5 rounded-xl border border-stone-200">
          <span className="text-stone-500 block">Maqro' yang Dibaca (Al-Hujaj):</span>
          <b className="text-stone-800">{pertemuan.maqro_hujaj || "-"}</b>
        </div>
        <div className="bg-white p-2.5 rounded-xl border border-stone-200">
          <span className="text-stone-500 block">Maqro' yang Dibaca (Fathul Qorib):</span>
          <b className="text-stone-800">{pertemuan.maqro_fathul_qorib || "-"}</b>
        </div>
      </div>

      <div>
        <p className="text-xs font-bold text-stone-700 mb-2">
          Daftar Hadir ({daftarHadir ? daftarHadir.length : "..."} Orang):
        </p>
        {daftarHadir === undefined ? (
          <p className="text-xs text-stone-400">Memuat daftar hadir...</p>
        ) : daftarHadir.length === 0 ? (
          <p className="text-xs text-stone-400">Tidak ada data kehadiran tercatat.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {daftarHadir.map((org, i) => (
              <div
                key={org._id}
                className="bg-white px-3 py-1.5 rounded-lg border border-stone-200 text-xs flex justify-between"
              >
                <span className="font-medium text-stone-800">
                  {i + 1}. {org.nama}
                </span>
                <span className="text-stone-400 text-[11px]">{org.alamat}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
function TabAdmin({
  isAdmin,
  setIsAdmin,
  pertemuanAktif,
  riwayatPertemuan,
  personalia,
  hadirIds,
  onToggleHadir,
}: {
  isAdmin: boolean;
  setIsAdmin: (v: boolean) => void;
  pertemuanAktif: any;
  riwayatPertemuan: any[];
  personalia: any[];
  hadirIds: string[];
  onToggleHadir: (pertemuanId: Id<"pertemuan">, personaliaId: Id<"personalia">) => void;
}) {

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorLogin, setErrorLogin] = useState("");
  const [subTab, setSubTab] = useState<"absen" | "jadwal" | "anggota" | "acara">("absen");
  const cekLogin = useMutation(api.rutinan.cekLoginAdmin);
  const updateRundownMutation = useMutation(api.rutinan.updateRundownAcara);
  const toggleSkipAcaraMutation = useMutation(api.rutinan.toggleSkipAcara);
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorLogin("");
    const ok = await cekLogin({ username, password });
    if (ok) {
      setIsAdmin(true);
    } else {
      setErrorLogin("Username atau password salah.");
    }
  };

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200 max-w-sm mx-auto">
        <div className="flex items-center gap-2 text-emerald-900 font-bold text-base mb-4">
          <Lock className="w-5 h-5 text-emerald-700" />
          <span>Login Pengurus / Admin</span>
        </div>

        {errorLogin && (
          <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded-xl mb-3 border border-rose-200">
            {errorLogin}
          </p>
        )}

        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-stone-700">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-stone-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>
          <button
            type="submit"
            className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-semibold py-2.5 rounded-xl text-sm transition"
          >
            Masuk Admin
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-center justify-between">
        <span className="text-xs font-bold text-amber-900">Mode Admin Aktif</span>
        <button
          onClick={() => setIsAdmin(false)}
          className="flex items-center gap-1 text-xs text-rose-700 font-semibold bg-white px-2.5 py-1 rounded-lg border border-rose-200"
        >
          <LogOut className="w-3.5 h-3.5" /> Keluar
        </button>
      </div>
               <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-stone-200">
        <button
          onClick={() => setSubTab("absen")}
          className={`py-2 px-1 text-[11px] sm:text-xs font-semibold rounded-xl transition ${
            subTab === "absen" ? "bg-emerald-800 text-white" : "text-stone-600 hover:bg-stone-50"
          }`}
        >
          Centang Hadir
        </button>
        <button
          onClick={() => setSubTab("jadwal")}
          className={`py-2 px-1 text-[11px] sm:text-xs font-semibold rounded-xl transition ${
            subTab === "jadwal" ? "bg-emerald-800 text-white" : "text-stone-600 hover:bg-stone-50"
          }`}
        >
          Jadwal & Maqro'
        </button>
        <button
          onClick={() => setSubTab("anggota")}
          className={`py-2 px-1 text-[11px] sm:text-xs font-semibold rounded-xl transition ${
            subTab === "anggota" ? "bg-emerald-800 text-white" : "text-stone-600 hover:bg-stone-50"
          }`}
        >
          Personalia
        </button>
        <button
          onClick={() => setSubTab("acara")}
          className={`py-2 px-1 text-[11px] sm:text-xs font-semibold rounded-xl transition ${
            subTab === "acara" ? "bg-emerald-800 text-white" : "text-stone-600 hover:bg-stone-50"
          }`}
        >
          Kontrol Acara
        </button>
      </div>

              {subTab === "absen" && (
        <AdminAbsensi
          semuaPertemuan={[
            ...(pertemuanAktif ? [pertemuanAktif] : []),
            ...riwayatPertemuan,
          ]}
          pertemuanAktif={pertemuanAktif}
          personalia={personalia}
          hadirAktifIds={hadirIds}
          onToggleHadir={onToggleHadir}
        />
      )}

     {subTab === "jadwal" && (
  <AdminJadwal
    semuaPertemuan={[
      ...(pertemuanAktif ? [pertemuanAktif] : []),
      ...riwayatPertemuan,
    ]}
  />
)}

      {subTab === "anggota" && <AdminPersonalia personalia={personalia} />}
       {subTab === "acara" &&
        (pertemuanAktif ? (
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-800">Kontrol Rangkaian Acara</h3>
                <p className="text-[11px] text-stone-500">Tap sesi untuk LIVE, atau tap Skip jika dilewati</p>
              </div>
              {((pertemuanAktif.acara_berlangsung ?? 0) > 0 || (pertemuanAktif.acara_skip?.length ?? 0) > 0) && (
                <button
                  type="button"
                  onClick={() => updateRundownMutation({ id: pertemuanAktif._id, tahap: 0 })}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-stone-100 text-stone-600 hover:bg-stone-200"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {DAFTAR_RUNDOWN.map((item) => {
                const aktifTahap = pertemuanAktif.acara_berlangsung ?? 0;
                const daftarSkip: number[] = pertemuanAktif.acara_skip ?? [];
                const sedangBerlangsung = aktifTahap === item.no;
                const isSkipped = daftarSkip.includes(item.no);
                const sudahSelesai = !isSkipped && aktifTahap > item.no;

                return (
                  <div
                    key={item.no}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all ${
                      isSkipped
                        ? "bg-amber-50/70 border-amber-200 text-stone-500"
                        : sedangBerlangsung
                        ? "bg-emerald-700 border-emerald-700 text-white shadow-sm"
                        : sudahSelesai
                        ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                        : "bg-stone-50 border-stone-200 text-stone-700"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => updateRundownMutation({ id: pertemuanAktif._id, tahap: item.no })}
                      className="flex-1 flex items-center justify-between gap-2 py-0.5 text-left"
                    >
                      <span className={`text-xs font-semibold ${isSkipped ? "line-through text-stone-400" : ""}`}>
                        {item.no}. {item.judul}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          isSkipped
                            ? "bg-amber-200 text-amber-900"
                            : sedangBerlangsung
                            ? "bg-amber-300 text-stone-900"
                            : sudahSelesai
                            ? "bg-emerald-200 text-emerald-900"
                            : "bg-stone-200 text-stone-600"
                        }`}
                      >
                        {isSkipped ? "Dilewati" : sedangBerlangsung ? "● LIVE" : sudahSelesai ? "✓ Selesai" : "Pilih"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSkipAcaraMutation({ id: pertemuanAktif._id, no_acara: item.no })}
                      className={`text-[10px] font-bold px-2 py-1 rounded-lg border shrink-0 transition-colors ${
                        isSkipped
                          ? "bg-amber-500 border-amber-500 text-white"
                          : sedangBerlangsung
                          ? "bg-emerald-800 border-emerald-600 text-emerald-100 hover:bg-emerald-900"
                          : "bg-white border-stone-200 text-stone-500 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300"
                      }`}
                    >
                      {isSkipped ? "Batal" : "Skip"}
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => updateRundownMutation({ id: pertemuanAktif._id, tahap: 8 })}
                className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all ${
                  (pertemuanAktif.acara_berlangsung ?? 0) >= 8
                    ? "bg-stone-800 border-stone-800 text-white"
                    : "bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100"
                }`}
              >
                <span className="text-xs font-semibold">8. Acara Selesai</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    (pertemuanAktif.acara_berlangsung ?? 0) >= 8
                      ? "bg-emerald-400 text-stone-900"
                      : "bg-stone-200 text-stone-600"
                  }`}
                >
                  {(pertemuanAktif.acara_berlangsung ?? 0) >= 8 ? "✓ Tutup" : "Selesai"}
                </span>
              </button>
            </div>
          </div>
      
        ) : (
          <div className="bg-white rounded-2xl p-6 text-center text-xs text-stone-500 border border-stone-200">
            Belum ada jadwal pertemuan aktif. Buat dulu di tab <b>Jadwal & Maqro'</b>.
          </div>
        ))}
    </div>
  );
}

function AdminAbsensi({
  semuaPertemuan,
  pertemuanAktif,
  personalia,
  hadirAktifIds,
  onToggleHadir,
}: {
  semuaPertemuan: any[];
  pertemuanAktif: any;
  personalia: any[];
  hadirAktifIds: string[];
  onToggleHadir: (pertemuanId: Id<"pertemuan">, personaliaId: Id<"personalia">) => void;
}) {
  const [cari, setCari] = useState("");
  const [pilihPertemuanId, setPilihPertemuanId] = useState<string>("");
  const [bukaPilihPertemuan, setBukaPilihPertemuan] = useState(false);

  const pertemuanTerpilih =
    semuaPertemuan.find((p) => p._id === pilihPertemuanId) || pertemuanAktif;

  const isAktif =
    pertemuanTerpilih && pertemuanAktif && pertemuanTerpilih._id === pertemuanAktif._id;

  const hadirRiwayat = useQuery(
    api.rutinan.getHadirByPertemuan,
    pertemuanTerpilih && !isAktif
      ? { pertemuan_id: pertemuanTerpilih._id }
      : "skip"
  );

  const hadirIds: string[] = isAktif
    ? hadirAktifIds
    : (hadirRiwayat || []).map((o: any) => o._id);

  if (!pertemuanTerpilih) {
    return (
      <div className="bg-white p-5 rounded-2xl text-center text-xs text-stone-600 border border-stone-200">
        Buat jadwal pertemuan dulu di tab <b>Jadwal & Maqro'</b> sebelum mencentang kehadiran.
      </div>
    );
  }

  const filtered = personalia.filter((p) =>
    p.nama.toLowerCase().includes(cari.toLowerCase())
  );

  return (
    <div className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 space-y-3">
      <button
        type="button"
        onClick={() => setBukaPilihPertemuan(!bukaPilihPertemuan)}
        className="w-full flex items-center justify-between text-left bg-stone-50 hover:bg-emerald-50/60 p-3 rounded-xl border border-stone-200 transition"
      >
        <div className="min-w-0 pr-2">
          <p className="text-[11px] text-stone-500">
            Absensi Pertemuan (Ketuk untuk ganti):
          </p>
          <h3 className="font-bold text-sm text-stone-900 truncate mt-0.5">
            {pertemuanTerpilih.tuan_rumah}
          </h3>
          <p className="text-[11px] text-emerald-700">{pertemuanTerpilih.tanggal}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full">
            Hadir: {hadirIds.length}
          </span>
          {bukaPilihPertemuan ? (
            <ChevronUp className="w-4 h-4 text-stone-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500" />
          )}
        </div>
      </button>

      {bukaPilihPertemuan && (
        <div className="bg-stone-50 p-2 rounded-xl border border-emerald-200 space-y-1.5 max-h-56 overflow-y-auto">
          <p className="text-[11px] font-bold text-emerald-800 px-2 py-1">
            Pilih Pertemuan yang Ingin Dibenahi:
          </p>
          {semuaPertemuan.map((item) => {
            const sedangDipilih = item._id === pertemuanTerpilih._id;
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => {
                  setPilihPertemuanId(item._id);
                  setBukaPilihPertemuan(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 ${
                  sedangDipilih
                    ? "bg-emerald-800 text-white font-semibold"
                    : "bg-white hover:bg-emerald-50 text-stone-800 border border-stone-200"
                }`}
              >
                <div className="truncate">
                  <p className="truncate">{item.tuan_rumah}</p>
                  <p
                    className={`text-[10px] ${
                      sedangDipilih ? "text-emerald-200" : "text-stone-500"
                    }`}
                  >
                    {item.tanggal}
                  </p>
                </div>
                {item.is_aktif && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 ${
                      sedangDipilih
                        ? "bg-amber-400 text-stone-950 font-bold"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    Aktif
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <input
        type="text"
        placeholder="Cari nama untuk dicentang..."
        value={cari}
        onChange={(e) => setCari(e.target.value)}
        className="w-full px-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl"
      />

      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
        {filtered.map((p) => {
          const sudahHadir = hadirIds.includes(p._id);
          return (
            <button
              key={p._id}
              onClick={() => onToggleHadir(pertemuanTerpilih._id, p._id)}
              className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition ${
                sudahHadir
                  ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                  : "bg-white border-stone-200 text-stone-700 hover:bg-stone-50"
              }`}
            >
              <div>
                <p className="text-sm font-semibold">{p.nama}</p>
                <p className="text-[11px] text-stone-500">{p.alamat}</p>
              </div>
              {sudahHadir ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-stone-300 shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AdminJadwal({ semuaPertemuan }: { semuaPertemuan: any[] }) {
  const simpanPertemuan = useMutation(api.rutinan.simpanPertemuan);
  const hapusPertemuan = useMutation(api.rutinan.hapusPertemuan);
  const setPertemuanAktif = useMutation(api.rutinan.setPertemuanAktif);

  const [editId, setEditId] = useState<Id<"pertemuan"> | undefined>(undefined);
  const [tanggal, setTanggal] = useState("");
  const [waktu, setWaktu] = useState("13.30 WIB");
  const [tuanRumah, setTuanRumah] = useState("");
  const [alamat, setAlamat] = useState("");
  const [linkMaps, setLinkMaps] = useState("");
  const [maqroHujaj, setMaqroHujaj] = useState("");
  const [maqroFathul, setMaqroFathul] = useState("");
  const [pesan, setPesan] = useState("");

  const resetForm = () => {
    setEditId(undefined);
    setTanggal("");
    setWaktu("13.30 WIB");
    setTuanRumah("");
    setAlamat("");
    setLinkMaps("");
    setMaqroHujaj("");
    setMaqroFathul("");
  };

  const mulaiEdit = (p: any) => {
    setEditId(p._id);
    setTanggal(p.tanggal);
    setWaktu(p.waktu);
    setTuanRumah(p.tuan_rumah);
    setAlamat(p.alamat);
    setLinkMaps(p.link_maps || "");
    setMaqroHujaj(p.maqro_hujaj || "");
    setMaqroFathul(p.maqro_fathul_qorib || "");
    setPesan("Sedang mengedit data pertemuan...");
  };

  const handleSimpan = async (e: React.FormEvent) => {
    e.preventDefault();
    await simpanPertemuan({
      id: editId,
      tanggal,
      waktu,
      tuan_rumah: tuanRumah,
      alamat,
      link_maps: linkMaps,
      maqro_hujaj: maqroHujaj,
      maqro_fathul_qorib: maqroFathul,
      buatBaruAktif: !editId,
    });
    resetForm();
    setPesan("Berhasil disimpan dan form sudah dikosongkan!");
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-emerald-900">
            {editId ? "Edit Jadwal Pertemuan" : "Tambah Jadwal Pertemuan Baru"}
          </h3>
          {editId && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setPesan("");
              }}
              className="text-xs bg-stone-200 text-stone-700 font-semibold px-2.5 py-1 rounded-lg"
            >
              Batal Edit
            </button>
          )}
        </div>

        {pesan && (
          <p className="text-xs bg-emerald-50 text-emerald-800 p-2.5 rounded-xl border border-emerald-200">
            {pesan}
          </p>
        )}

        <form onSubmit={handleSimpan} className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-stone-700">Pilih Tanggal Pertemuan</label>
            <input
              type="date"
              onChange={(e) => {
                if (e.target.value) setTanggal(formatTanggalJawa(e.target.value));
              }}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl bg-stone-50"
            />
            <input
              type="text"
              required
              readOnly
              placeholder="Otomatis terisi Hari Pasaran & Tanggal..."
              value={tanggal}
              className="w-full mt-2 px-3 py-2 text-sm font-semibold text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700">Waktu</label>
            <input
              type="text"
              required
              value={waktu}
              onChange={(e) => setWaktu(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700">Nama Tuan Rumah</label>
            <input
              type="text"
              required
              value={tuanRumah}
              onChange={(e) => setTuanRumah(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700">Alamat Lengkap</label>
            <textarea
              required
              rows={2}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700">Link Google Maps</label>
            <input
              type="url"
              placeholder="https://goo.gl..."
              value={linkMaps}
              onChange={(e) => setLinkMaps(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700">
              Maqro' yang Akan Dibaca (Kitab Al-Hujaj Al-Qath'iyyah)
            </label>
            <input
              type="text"
              placeholder="Mulai Bab / Halaman..."
              value={maqroHujaj}
              onChange={(e) => setMaqroHujaj(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-700">
              Maqro' yang Akan Dibaca (Kitab Fathul Qorib)
            </label>
            <input
              type="text"
              placeholder="Mulai Bab / Halaman..."
              value={maqroFathul}
              onChange={(e) => setMaqroFathul(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-semibold py-2.5 rounded-xl text-sm transition"
          >
            {editId ? "Simpan Perubahan" : "Simpan Jadwal & Maqro'"}
          </button>
        </form>
      </div>

      {/* DAFTAR HISTORY JADWAL DI ADMIN */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-stone-600 px-1">
          Daftar Semua Pertemuan ({semuaPertemuan.length})
        </h4>
        {semuaPertemuan.map((item) => (
          <div
            key={item._id}
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
              item.is_aktif
                ? "bg-emerald-50/80 border-emerald-400"
                : "bg-white border-stone-200"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-emerald-800">{item.tanggal}</span>
                {item.is_aktif && (
                  <span className="text-[10px] bg-emerald-700 text-white px-2 py-0.5 rounded-full font-semibold">
                    Aktif Depan
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-stone-900 truncate mt-0.5">
                {item.tuan_rumah}
              </p>
              <p className="text-xs text-stone-500 truncate">{item.alamat}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!item.is_aktif && (
                <button
                  type="button"
                  onClick={() => setPertemuanAktif({ id: item._id })}
                  className="px-2 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-semibold"
                >
                  Aktifkan
                </button>
              )}
              <button
                type="button"
                onClick={() => mulaiEdit(item)}
                className="p-2 bg-amber-50 text-amber-700 rounded-lg border border-amber-200"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm("Hapus jadwal pertemuan ini?")) hapusPertemuan({ id: item._id });
                }}
                className="p-2 bg-rose-50 text-rose-700 rounded-lg border border-rose-200"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
const DATA_AWAL_ALUMNI = [
  // AREA BLITAR
  { nama: "Bp. Zaky", alamat: "Kayen – Kademangan (Blitar)" },
  { nama: "Bp. Jupri Musa", alamat: "Sukosewu – Gandusari (Blitar)" },
  { nama: "Bp. Ahyak", alamat: "Mronjo – Talun (Blitar)" },
  { nama: "Bp. H. Nur Kholis Taslim", alamat: "Bangsri – Nglegok (Blitar)" },
  { nama: "Bp. H. Farhan", alamat: "Mojokerto" },
  { nama: "Bp. Mahfudz", alamat: "Selatan Pom Bence Wetan (Blitar)" },
  { nama: "Bp. Ky. Khumaidi", alamat: "Purworejo - Sanan Kulon (Blitar)" },
  { nama: "Bp. Thoha", alamat: "Pagerwojo – Kesamben (Blitar)" },
  { nama: "Bp. Khoirul Hadi", alamat: "Kebonagung – Selopuro (Blitar)" },
  { nama: "Bp. Yusuf", alamat: "Jajakan – Kesamben (Blitar)" },
  { nama: "Bp. Adib", alamat: "Pagerwojo – Kesamben (Blitar)" },
  { nama: "Bp. Wawan", alamat: "Ploso – Selopuro (Blitar)" },
  { nama: "Bp. Munajat", alamat: "Ploso – Selopuro (Blitar)" },
  { nama: "Bp. Ah. Najamudin", alamat: "Darungan – Popoh (Blitar)" },
  { nama: "Bp. Zaini Murtadlo", alamat: "Jambewangi – Selopuro (Blitar)" },
  { nama: "Bp. Khoirudin", alamat: "Ploso – Selopuro (Blitar)" },
  { nama: "Bp. Irfan Sholih", alamat: "Jajar – Selopuro (Blitar)" },
  { nama: "Bp. Nurhadi", alamat: "Sambong – Kanigoro (Blitar)" },
  { nama: "Bp. Iqbal", alamat: "Sambong – Kanigoro (Blitar)" },
  { nama: "Bp. Nurcholis Gendut", alamat: "Banggle (Blitar)" },
  { nama: "Bp. Hanif", alamat: "Gasri – Garum (Blitar)" },
  { nama: "Bp. Samsi", alamat: "Tlogo (Blitar)" },
  { nama: "Bp. Muqorrobin", alamat: "Semanding – Banggle (Blitar)" },
  { nama: "Bp. Abdul Wahid", alamat: "Jaring (Blitar)" },
  { nama: "Bp. Asnawi Mangku Alam", alamat: "Margomulyo (Blitar)" },
  { nama: "Bp. Karom", alamat: "Rampal Ombo (Blitar)" },
  { nama: "Bp. Afandi", alamat: "Rampal Ombo (Blitar)" },
  { nama: "Bp. Agus", alamat: "Judel (Blitar)" },
  { nama: "Bp. Mundir", alamat: "Manukan – Garum (Blitar)" },
  { nama: "Bp. Siroj Baidlowi", alamat: "Bangsri (Blitar)" },
  { nama: "Bp. H. Nurcholis", alamat: "Bangsri (Blitar)" },
  { nama: "Bp. Ihya'udin", alamat: "Ploso (Blitar)" },
  { nama: "Bp. Suhadak", alamat: "Bangsri (Blitar)" },
  { nama: "Bp. Hariadi", alamat: "Makam Bung Karno (Blitar)" },
  { nama: "Bp. Bisrul Kahfi", alamat: "Cangkring, Selatan Terminal (Blitar)" },
  { nama: "Bp. Im. Mashari", alamat: "Kunden – Blitar" },
  { nama: "Bp. Munir", alamat: "Jabung (Blitar)" },
  { nama: "Bp. Mujib", alamat: "Gendong (Blitar)" },
  { nama: "Bp. Agus Syafii", alamat: "Srengat (Blitar)" },
  { nama: "Bp. Hasyim", alamat: "Area Blitar" },
  { nama: "Bp. Rofiq", alamat: "Tuliskriyo - Sanan Kulon (Blitar)" },
  { nama: "Bp. Asnawi", alamat: "Srengat (Blitar)" },
  { nama: "Bp. Rohman", alamat: "Jimbe – Kademangan (Blitar)" },
  { nama: "Bp. Rohim", alamat: "Jimbe – Kademangan (Blitar)" },
  { nama: "Bp. Im. Syafii (Profesor)", alamat: "Area Blitar" },
  { nama: "Bp. Lukman", alamat: "Tingal – Garum (Blitar)" },
  { nama: "Bu. Afifah", alamat: "Bendowulung (Blitar)" },
  { nama: "Bu. Shofiah", alamat: "Kademangan (Blitar)" },
 ];

function AdminPersonalia({ personalia }: { personalia: any[] }) {
  const simpan = useMutation(api.rutinan.simpanPersonalia);
  const hapus = useMutation(api.rutinan.hapusPersonalia);

  const [cari, setCari] = useState("");
  const [bukaForm, setBukaForm] = useState(false);
  const [editId, setEditId] = useState<Id<"personalia"> | undefined>(undefined);
  const [nama, setNama] = useState("");
  const [alamat, setAlamat] = useState("");
  const [lulusMhm, setLulusMhm] = useState("");
  const [tahunPulang, setTahunPulang] = useState("");
  const [noWa, setNoWa] = useState("");
  const [konfirmasiHapusId, setKonfirmasiHapusId] = useState<Id<"personalia"> | null>(null);

  const resetForm = () => {
    setEditId(undefined);
    setNama("");
    setAlamat("");
    setLulusMhm("");
    setTahunPulang("");
    setNoWa("");
    setBukaForm(false);
  };

  const handleSimpan = async (e: React.FormEvent) => {
    e.preventDefault();
    await simpan({
      id: editId,
      nama,
      alamat,
      lulus_mhm: lulusMhm,
      tahun_pulang: tahunPulang,
      no_wa: noWa,
    });
    resetForm();
  };

  const mulaiEdit = (p: any) => {
    setEditId(p._id);
    setNama(p.nama);
    setAlamat(p.alamat);
    setLulusMhm(p.lulus_mhm);
    setTahunPulang(p.tahun_pulang);
    setNoWa(p.no_wa);
    setKonfirmasiHapusId(null);
    setBukaForm(true);
  };

  const filtered = personalia.filter(
    (p) =>
      p.nama.toLowerCase().includes(cari.toLowerCase()) ||
      p.alamat.toLowerCase().includes(cari.toLowerCase())
  );

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => {
          resetForm();
          setBukaForm(true);
        }}
        className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-semibold py-2.5 px-4 rounded-2xl text-sm flex items-center justify-center gap-2 shadow-sm transition"
      >
        <Plus className="w-4 h-4" />
        <span>Tambah Personalia Baru</span>
      </button>

      {/* KOTAK PENCARIAN PERSONALIA ADMIN */}
      <div className="relative">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="Cari nama atau alamat alumni..."
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-emerald-600"
        />
      </div>

      {/* FORM MENGAMBANG (MODAL POPUP) UNTUK TAMBAH & EDIT */}
      {bukaForm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={resetForm}
        >
          <form
            onSubmit={handleSimpan}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white p-5 rounded-2xl shadow-2xl border border-emerald-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-stone-100">
              <h3 className="font-bold text-base text-emerald-900">
                {editId ? "Edit Data Alumni" : "Tambah Personalia Baru"}
              </h3>
              <button
                type="button"
                onClick={resetForm}
                className="text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold px-2.5 py-1 rounded-lg"
              >
                Tutup
              </button>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-stone-600">Nama Lengkap</label>
              <input
                type="text"
                required
                placeholder="Nama Lengkap"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-stone-600">Alamat</label>
              <input
                type="text"
                required
                placeholder="Alamat (Desa / Kecamatan)"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-stone-600">Tahun Masuk</label>
                <input
                  type="text"
                  placeholder="cth. 2008"
                  value={lulusMhm}
                  onChange={(e) => setLulusMhm(e.target.value)}
                  className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-stone-600">Tahun Pulang</label>
                <input
                  type="text"
                  placeholder="cth. 2018"
                  value={tahunPulang}
                  onChange={(e) => setTahunPulang(e.target.value)}
                  className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-stone-600">No. WhatsApp</label>
              <input
                type="tel"
                placeholder="08..."
                value={noWa}
                onChange={(e) => setNoWa(e.target.value)}
                className="w-full mt-1 px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 bg-emerald-800 hover:bg-emerald-900 text-white font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{editId ? "Simpan Perubahan" : "Simpan"}</span>
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 bg-stone-200 text-stone-700 rounded-xl text-sm font-semibold"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="space-y-2">
        {filtered.map((p) => {
          const sedangKonfirmasiHapus = konfirmasiHapusId === p._id;
          return (
            <div
              key={p._id}
              className="bg-white p-3 rounded-xl border border-stone-200 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-stone-800 truncate">{p.nama}</p>
                  <p className="text-xs text-stone-500 truncate">{p.alamat}</p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => mulaiEdit(p)}
                    className="p-2 bg-amber-50 text-amber-700 rounded-lg border border-amber-200"
                    title="Edit"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setKonfirmasiHapusId(sedangKonfirmasiHapus ? null : p._id)}
                    className="p-2 bg-rose-50 text-rose-700 rounded-lg border border-rose-200"
                    title="Hapus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {sedangKonfirmasiHapus && (
                <div className="flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                  <span className="text-xs font-semibold text-rose-900">
                    Yakin hapus data ini?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await hapus({ id: p._id });
                        setKonfirmasiHapusId(null);
                      }}
                      className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-md"
                    >
                      Ya
                    </button>
                    <button
                      type="button"
                      onClick={() => setKonfirmasiHapusId(null)}
                      className="px-2.5 py-1 bg-white border border-stone-300 text-stone-700 text-xs font-semibold rounded-md"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
