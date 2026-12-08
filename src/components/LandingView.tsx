import { useState, useEffect, useMemo, type FormEvent } from 'react';
import {
  Trophy,
  Plus,
  Search,
  LogIn,
  LogOut,
  ArrowRight,
  Users,
  Calendar,
  ShieldCheck,
  Loader2,
  Building2,
  X,
  RefreshCw,
} from 'lucide-react';
import type { AuthUser, PondokSummary } from '../types';
import { slugifyPondok } from '../utils';
import LoginModal from './LoginModal';

interface LandingViewProps {
  authUser: AuthUser | null;
  onNavigate: (path: string) => void;
  onAuthChange: (user: AuthUser | null) => void;
  initialOpenLogin?: boolean;
}

export default function LandingView({
  authUser,
  onNavigate,
  onAuthChange,
  initialOpenLogin = false,
}: LandingViewProps) {
  const [pondoks, setPondoks] = useState<PondokSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [showLoginModal, setShowLoginModal] = useState(initialOpenLogin);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const [pondokName, setPondokName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [subtitle, setSubtitle] = useState('Kompetisi Santri • ±5 Menit/Laga');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [initialTeamsCount, setInitialTeamsCount] = useState<number>(6);
  const [registerError, setRegisterError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  const fetchPondoks = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/pondoks');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.pondoks)) {
          setPondoks(data.pondoks);
        }
      }
    } catch {
      setPondoks([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    document.title = 'Liga Futsal Pondok • Platform Klasemen Multi-Pondok';
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/pondoks');
        if (!cancelled && res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.pondoks)) {
            setPondoks(data.pondoks);
          }
        }
      } catch {
        if (!cancelled) setPondoks([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPondoks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pondoks;
    return pondoks.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    );
  }, [pondoks, searchQuery]);

  const handlePondokNameChange = (value: string) => {
    setPondokName(value);
    if (!slugManuallyEdited) {
      setSlugInput(slugifyPondok(value));
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRegisterError('');
    setIsRegistering(true);

    try {
      const res = await fetch('/api/auth/register-pondok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pondokName: pondokName.trim(),
          slug: slugInput.trim(),
          subtitle: subtitle.trim(),
          username: username.trim().toLowerCase(),
          password,
          initialTeamsCount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRegisterError(data.error || 'Gagal mendaftarkan pondok');
        return;
      }

      onAuthChange(data.user);
      setShowRegisterModal(false);
      onNavigate(`/${data.pondok.slug}`);
    } catch {
      setRegisterError('Gagal terhubung ke server');
    } finally {
      setIsRegistering(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    onAuthChange(null);
  };

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 font-sans pb-16 selection:bg-lime-400 selection:text-slate-950">
      <header className="bg-[#0b101d]/95 border-b border-slate-800/80 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-3.5 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/favicon.svg"
              alt="Logo Liga Futsal Pondok"
              className="w-9 h-9 rounded-xl shadow-lg shadow-emerald-500/20 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-sm sm:text-base font-black italic tracking-tight uppercase text-white leading-tight break-words">
                LIGA FUTSAL PONDOK
              </h1>
              <p className="text-[11px] sm:text-[10px] text-slate-400 font-medium leading-snug">
                Platform Klasemen & Jadwal Kompetisi Santri Multi-Pondok
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            {authUser ? (
              <>
                {authUser.slug && (
                  <button
                    onClick={() => onNavigate(`/${authUser.slug}`)}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl shadow transition active:scale-95 min-w-0"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Kelola: {authUser.pondokName || authUser.slug}</span>
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setShowLoginModal(true)}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition active:scale-95"
                >
                  <LogIn className="w-3.5 h-3.5 text-lime-400" />
                  Login Admin
                </button>
                <button
                  onClick={() => setShowRegisterModal(true)}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-lime-400/20 transition active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Daftar Pondok
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3.5 mt-5 space-y-5">
        <section className="relative overflow-hidden bg-gradient-to-br from-[#0e1526] via-[#0b101d] to-[#080c16] border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-2xl">
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-lime-400 via-emerald-400 to-cyan-500"></div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/70 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                <Trophy className="w-3 h-3 text-lime-400" />
                Multi-Tenant Liga Santri
              </span>
              <h2 className="text-xl sm:text-3xl font-black italic uppercase tracking-tight text-white leading-tight">
                Satu Platform Untuk Liga Futsal Setiap Pondok
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Santri, ustadz, dan wali santri dapat langsung memantau klasemen, jadwal, dan top skor tanpa login.
                Setiap pondok memiliki halaman publik dan admin terpisah yang aman.
              </p>
            </div>

            <div className="flex sm:flex-col gap-2 shrink-0">
              <button
                onClick={() => setShowRegisterModal(true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-lime-400/20 transition active:scale-95"
              >
                <Plus className="w-4 h-4" />
                Daftarkan Pondok Baru
              </button>
              {!authUser && (
                <button
                  onClick={() => setShowLoginModal(true)}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition active:scale-95"
                >
                  <LogIn className="w-4 h-4 text-lime-400" />
                  Masuk Sebagai Admin
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-black italic uppercase text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-lime-400" />
                Daftar Liga Pondok ({filteredPondoks.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Pilih pondok untuk melihat klasemen, jadwal laga, dan top skor
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama atau slug pondok..."
                  className="w-full bg-[#0b101d] border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:border-lime-400 outline-none"
                />
              </div>
              <button
                onClick={fetchPondoks}
                title="Refresh Daftar Pondok"
                className="p-2 bg-[#0b101d] hover:bg-slate-800 text-slate-300 rounded-xl border border-slate-800 transition"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-lime-400' : ''}`} />
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center bg-[#0b101d] border border-slate-800 rounded-2xl">
              <Loader2 className="w-6 h-6 text-lime-400 animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-400">Memuat daftar pondok...</p>
            </div>
          ) : filteredPondoks.length === 0 ? (
            <div className="py-12 px-4 text-center bg-[#0b101d] border border-dashed border-slate-800 rounded-2xl space-y-3">
              <Trophy className="w-9 h-9 text-slate-600 mx-auto" />
              <div>
                <p className="text-sm font-bold text-slate-200">
                  {pondoks.length === 0
                    ? 'Belum ada pondok terdaftar'
                    : 'Pondok tidak ditemukan'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {pondoks.length === 0
                    ? 'Daftarkan pondok pertama Anda untuk mulai membuat jadwal dan klasemen liga futsal.'
                    : 'Coba kata kunci pencarian lain.'}
                </p>
              </div>
              {pondoks.length === 0 && (
                <button
                  onClick={() => setShowRegisterModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Daftarkan Pondok Sekarang
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredPondoks.map((pondok) => {
                const isOwnAdmin = authUser?.pondokId === pondok.id;
                return (
                  <button
                    key={pondok.id}
                    type="button"
                    onClick={() => onNavigate(`/${pondok.slug}`)}
                    className="text-left bg-[#0b101d] hover:bg-[#0f1628] border border-slate-800 hover:border-lime-400/50 rounded-2xl p-4 transition shadow-lg group flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-black italic text-white text-sm sm:text-base uppercase truncate group-hover:text-lime-300 transition">
                            {pondok.name}
                          </h4>
                          {isOwnAdmin && (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-950 border border-emerald-700/60 text-emerald-300 text-[9px] font-black uppercase">
                              Admin Anda
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                          {pondok.subtitle || 'Liga Futsal Santri'}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-lime-400 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-800/80 text-[11px] text-slate-400">
                      <span className="font-mono text-[10px] text-lime-400/90 bg-slate-950 px-2 py-0.5 rounded-md border border-slate-800">
                        /{pondok.slug}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3 text-slate-500" />
                          {pondok.teamCount} Tim
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-500" />
                          {pondok.matchCount} Laga
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={(user) => {
          onAuthChange(user);
          setShowLoginModal(false);
          if (user.slug) {
            onNavigate(`/${user.slug}`);
          }
        }}
      />

      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#0b101d] border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black italic text-white text-sm uppercase">
                  Daftarkan Pondok Baru
                </h3>
                <p className="text-[11px] text-slate-400">
                  Buat halaman klasemen & akun admin khusus pondok Anda
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="p-4 space-y-3 overflow-y-auto">
              {registerError && (
                <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-800/70 text-rose-300 text-xs font-semibold">
                  {registerError}
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Nama Liga / Pondok
                </label>
                <input
                  type="text"
                  required
                  value={pondokName}
                  onChange={(e) => handlePondokNameChange(e.target.value)}
                  placeholder="Misal: Liga Futsal Al-Mukmin"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:border-lime-400 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  URL Slug Pondok
                </label>
                <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl overflow-hidden focus-within:border-lime-400">
                  <span className="pl-3 pr-1 text-xs text-slate-500 font-mono">/</span>
                  <input
                    type="text"
                    required
                    value={slugInput}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setSlugInput(slugifyPondok(e.target.value));
                    }}
                    placeholder="al-mukmin"
                    className="flex-1 bg-transparent py-2 pr-3 text-white text-xs font-mono outline-none"
                  />
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Hanya huruf kecil, angka, dan tanda hubung (-).
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Subtitle / Keterangan Singkat
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Kompetisi Santri • ±5 Menit/Laga"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:border-lime-400 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Username Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin_mukmin"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:border-lime-400 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Password Admin
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 karakter"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:border-lime-400 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Tim Awal Otomatis (Opsional)
                </label>
                <select
                  value={initialTeamsCount}
                  onChange={(e) => setInitialTeamsCount(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:border-lime-400 outline-none"
                >
                  <option value={0}>Kosong (Tambah tim sendiri nanti)</option>
                  <option value={4}>4 Tim Awal (Grup A - D)</option>
                  <option value={6}>6 Tim Awal (Grup A - F)</option>
                  <option value={8}>8 Tim Awal (Grup A - H)</option>
                </select>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="px-4 py-2 rounded-xl text-xs font-black bg-lime-400 hover:bg-lime-300 text-slate-950 shadow-lg flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isRegistering ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  {isRegistering ? 'Mendaftarkan...' : 'Buat Liga Pondok'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
