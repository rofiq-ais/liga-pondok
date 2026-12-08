import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { toPng } from 'html-to-image';
import {
  Calendar,
  BarChart2,
  Edit3,
  CheckCircle2,
  Printer,
  Flame,
  Clock,
  Loader2,
  RefreshCw,
  Plus,
  Trash2,
  Users,
  PlusCircle,
  MinusCircle,
  UserCheck,
  Settings2,
  ImageDown,
  ArrowLeft,
  LogIn,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  TEAM_COLOR_OPTIONS,
  type AuthUser,
  type EditionInfo,
  type Match,
  type MatchEvent,
  type Pondok,
  type Team,
} from '../types';
import {
  calculateStandings,
  calculateTopScorers,
  getMemberList,
  sortMatchesChronologically,
} from '../utils';
import LoginModal from './LoginModal';

interface LeagueDashboardProps {
  slug: string;
  authUser: AuthUser | null;
  onNavigate: (path: string) => void;
  onAuthChange: (user: AuthUser | null) => void;
}

export default function LeagueDashboard({
  slug,
  authUser,
  onNavigate,
  onAuthChange,
}: LeagueDashboardProps) {
  const [pondok, setPondok] = useState<Pondok | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [editions, setEditions] = useState<EditionInfo[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'standings' | 'matches' | 'topscorer' | 'teams'>(
    'standings'
  );
  const [standingsFilter, setStandingsFilter] = useState<'all' | number>('all');
  const [topScorerFilter, setTopScorerFilter] = useState<'all' | number>('all');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const [showLoginModal, setShowLoginModal] = useState(false);

  const standingsPosterRef = useRef<HTMLDivElement>(null);
  const eventSeqRef = useRef<number>(0);

  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [homeScoreInput, setHomeScoreInput] = useState<number>(0);
  const [awayScoreInput, setAwayScoreInput] = useState<number>(0);
  const [tempEvents, setTempEvents] = useState<MatchEvent[]>([]);
  const [activeTeamTabInModal, setActiveTeamTabInModal] = useState<'home' | 'away'>('home');
  const [customGoalName, setCustomGoalName] = useState<string>('');

  const [teamModalMode, setTeamModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamNameInput, setTeamNameInput] = useState<string>('');
  const [teamCodeInput, setTeamCodeInput] = useState<string>('');
  const [teamColorInput, setTeamColorInput] = useState<string>('bg-emerald-600');
  const [teamMembersInput, setTeamMembersInput] = useState<string>('');
  const [isSavingTeam, setIsSavingTeam] = useState<boolean>(false);

  const [showAddSingleMatchModal, setShowAddSingleMatchModal] = useState<boolean>(false);
  const [singleMatchHomeId, setSingleMatchHomeId] = useState<string>('');
  const [singleMatchAwayId, setSingleMatchAwayId] = useState<string>('');
  const [singleMatchLabel, setSingleMatchLabel] = useState<string>('');

  const [showEditEditionModal, setShowEditEditionModal] = useState<boolean>(false);
  const [editionTitleInput, setEditionTitleInput] = useState<string>('');
  const [editionDateInput, setEditionDateInput] = useState<string>('');
  const [isSavingEdition, setIsSavingEdition] = useState<boolean>(false);

  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [settingsName, setSettingsName] = useState<string>('');
  const [settingsSubtitle, setSettingsSubtitle] = useState<string>('');
  const [settingsPointsWin, setSettingsPointsWin] = useState<number>(3);
  const [settingsPointsDraw, setSettingsPointsDraw] = useState<number>(1);
  const [settingsPointsLoss, setSettingsPointsLoss] = useState<number>(0);
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);

  const isAdmin = Boolean(
    authUser && pondok && (authUser.role === 'superadmin' || authUser.pondokId === pondok.id)
  );

  const fetchPondokData = useCallback(async () => {
    setIsLoading(true);
    setNotFound(false);
    setLoadError('');
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/data`);
      if (res.status === 404) {
        setNotFound(true);
        setPondok(null);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoadError(data.error || 'Gagal memuat data pondok');
        return;
      }
      setPondok(data.pondok);
      setTeams(data.teams || []);
      setMatches(data.matches || []);
      setEditions(data.editions || []);
    } catch {
      setLoadError('Gagal terhubung ke server');
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/p/${encodeURIComponent(slug)}/data`);
        if (cancelled) return;
        if (res.status === 404) {
          setNotFound(true);
          setPondok(null);
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.success) {
          setLoadError(data.error || 'Gagal memuat data pondok');
          return;
        }
        setPondok(data.pondok);
        setTeams(data.teams || []);
        setMatches(data.matches || []);
        setEditions(data.editions || []);
      } catch {
        if (!cancelled) setLoadError('Gagal terhubung ke server');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (pondok) {
      document.title = `${pondok.name} • Liga Futsal Pondok`;
    } else if (notFound) {
      document.title = 'Pondok Tidak Ditemukan • Liga Futsal Pondok';
    }
  }, [pondok, notFound]);

  const availableRounds = useMemo(() => {
    const roundSet = new Set<number>();
    matches.forEach((m) => roundSet.add(m.round));
    editions.forEach((e) => roundSet.add(e.round));
    const rounds = Array.from(roundSet).sort((a, b) => a - b);
    return rounds.length > 0 ? rounds : [1];
  }, [matches, editions]);

  const activeRound = availableRounds.includes(selectedRound)
    ? selectedRound
    : (availableRounds[0] ?? 1);

  const getEditionInfo = (round: number): { title: string; dateLabel: string } => {
    const found = editions.find((e) => e.round === round);
    if (found) {
      return { title: found.title || `Edisi ${round}`, dateLabel: found.dateLabel || '' };
    }
    return { title: `Edisi ${round}`, dateLabel: '' };
  };

  const filteredMatchesForStandings = useMemo(() => {
    if (standingsFilter === 'all') return matches;
    return matches.filter((m) => m.round === standingsFilter);
  }, [matches, standingsFilter]);

  const standings = useMemo(
    () =>
      calculateStandings(teams, filteredMatchesForStandings, {
        pointsWin: pondok?.pointsWin ?? 3,
        pointsDraw: pondok?.pointsDraw ?? 1,
        pointsLoss: pondok?.pointsLoss ?? 0,
      }),
    [teams, filteredMatchesForStandings, pondok]
  );

  const topScorers = useMemo(
    () => calculateTopScorers(matches, teams, topScorerFilter),
    [matches, teams, topScorerFilter]
  );

  const sortedSelectedRoundMatches = useMemo(() => {
    const filtered = matches.filter((m) => m.round === activeRound);
    return sortMatchesChronologically(filtered);
  }, [matches, activeRound]);

  const roundRobinMatchCount = useMemo(() => {
    const n = teams.length;
    return n >= 2 ? (n * (n - 1)) / 2 : 0;
  }, [teams.length]);

  const getTeam = (id: string): Team =>
    teams.find((t) => t.id === id) || {
      id,
      name: 'Tim Dihapus',
      code: 'UNK',
      color: 'bg-slate-600',
      logoText: '?',
      members: '',
    };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    onAuthChange(null);
  };

  const handleExportImage = async () => {
    if (!standingsPosterRef.current || !pondok) return;
    setIsExporting(true);
    try {
      const dataUrl = await toPng(standingsPosterRef.current, {
        pixelRatio: 2,
        backgroundColor: '#060911',
      });
      const link = document.createElement('a');
      const label = standingsFilter === 'all' ? 'semua-edisi' : `edisi-${standingsFilter}`;
      link.download = `klasemen-${pondok.slug}-${label}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      alert('Gagal mengekspor gambar. Silakan coba lagi.');
    } finally {
      setIsExporting(false);
    }
  };

  const openEditModal = (match: Match) => {
    if (!isAdmin) return;
    setEditingMatch(match);
    setHomeScoreInput(match.homeScore ?? 0);
    setAwayScoreInput(match.awayScore ?? 0);
    setTempEvents(match.events ? [...match.events] : []);
    setActiveTeamTabInModal('home');
    setCustomGoalName('');
  };

  const handleAddGoalByMember = (teamId: string, playerName: string) => {
    if (!editingMatch || !playerName.trim()) return;
    eventSeqRef.current += 1;
    const seq = eventSeqRef.current;
    const newEvent: MatchEvent = {
      id: `e_${seq}`,
      minute: 1,
      type: 'goal',
      playerId: `p_${seq}`,
      playerName: playerName.trim(),
      teamId,
    };
    setTempEvents((prev) => [...prev, newEvent]);

    if (teamId === editingMatch.homeTeamId) {
      setHomeScoreInput((prev) => prev + 1);
    } else {
      setAwayScoreInput((prev) => prev + 1);
    }
    setCustomGoalName('');
  };

  const handleRemoveGoal = (index: number) => {
    if (!editingMatch) return;
    const target = tempEvents[index];
    if (target) {
      if (target.teamId === editingMatch.homeTeamId) {
        setHomeScoreInput((p) => Math.max(0, p - 1));
      } else {
        setAwayScoreInput((p) => Math.max(0, p - 1));
      }
    }
    setTempEvents((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveMatchScore = async () => {
    if (!editingMatch || !isAdmin) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/matches/${editingMatch.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          homeScore: Number(homeScoreInput),
          awayScore: Number(awayScoreInput),
          goals: tempEvents.map((ev) => ({
            teamId: ev.teamId,
            playerName: ev.playerName,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menyimpan skor pertandingan');
        return;
      }
      setEditingMatch(null);
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddNewEdition = async () => {
    if (!isAdmin) return;
    if (teams.length < 2) {
      alert('Tambahkan minimal 2 tim terlebih dahulu pada tab Tim sebelum membuat edisi.');
      return;
    }

    const hasExistingMatches = matches.length > 0 || editions.length > 0;
    const nextRound = hasExistingMatches ? Math.max(...availableRounds) + 1 : 1;
    const defaultTitle = `Edisi ${nextRound}`;
    const expectedCount = (teams.length * (teams.length - 1)) / 2;

    if (
      !confirm(
        `Buat ${defaultTitle} baru?\nSistem akan otomatis membuat ${expectedCount} pertandingan (${teams.length} tim saling berhadapan).`
      )
    ) {
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/editions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ round: nextRound, title: defaultTitle, dateLabel: '' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal membuat edisi');
        return;
      }
      await fetchPondokData();
      setSelectedRound(nextRound);
    } catch {
      alert('Gagal terhubung ke server');
    } finally {
      setIsLoading(false);
    }
  };

  const openAddSingleMatchModal = () => {
    if (!isAdmin) return;
    if (teams.length < 2) {
      alert('Minimal harus ada 2 tim untuk menambah pertandingan.');
      return;
    }
    setSingleMatchHomeId(teams[0].id);
    setSingleMatchAwayId(teams[1].id);
    setSingleMatchLabel('');
    setShowAddSingleMatchModal(true);
  };

  const handleAddSingleMatch = async () => {
    if (!isAdmin) return;
    if (singleMatchHomeId === singleMatchAwayId) {
      alert('Tim Home dan Tim Away tidak boleh sama!');
      return;
    }

    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/matches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round: activeRound,
          homeTeamId: singleMatchHomeId,
          awayTeamId: singleMatchAwayId,
          matchDate: singleMatchLabel.trim() || 'Laga Tambahan',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menambah pertandingan');
        return;
      }
      setShowAddSingleMatchModal(false);
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    }
  };

  const openEditEditionModal = () => {
    if (!isAdmin) return;
    const cur = getEditionInfo(activeRound);
    setEditionTitleInput(cur.title);
    setEditionDateInput(cur.dateLabel);
    setShowEditEditionModal(true);
  };

  const handleSaveEditionInfo = async () => {
    if (!isAdmin) return;
    setIsSavingEdition(true);
    const newTitle = editionTitleInput.trim() || `Edisi ${activeRound}`;
    const newDate = editionDateInput.trim();

    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/editions/info`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round: activeRound,
          title: newTitle,
          dateLabel: newDate,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menyimpan info edisi');
        return;
      }
      setShowEditEditionModal(false);
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    } finally {
      setIsSavingEdition(false);
    }
  };

  const handleDeleteEdition = async (roundToDelete: number) => {
    if (!isAdmin) return;
    const info = getEditionInfo(roundToDelete);
    if (!confirm(`Hapus ${info.title} beserta semua pertandingan & skor di dalamnya?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/editions/${roundToDelete}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menghapus edisi');
        return;
      }
      if (standingsFilter === roundToDelete) setStandingsFilter('all');
      if (topScorerFilter === roundToDelete) setTopScorerFilter('all');
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    if (!isAdmin) return;
    if (!confirm('Hapus pertandingan ini?')) return;
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/matches/${matchId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menghapus pertandingan');
        return;
      }
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    }
  };

  const openCreateTeamModal = () => {
    if (!isAdmin) return;
    const nextColor = TEAM_COLOR_OPTIONS[teams.length % TEAM_COLOR_OPTIONS.length].value;
    setTeamModalMode('create');
    setEditingTeam(null);
    setTeamNameInput('');
    setTeamCodeInput('');
    setTeamColorInput(nextColor);
    setTeamMembersInput('');
  };

  const openEditTeamModal = (t: Team) => {
    if (!isAdmin) return;
    setTeamModalMode('edit');
    setEditingTeam(t);
    setTeamNameInput(t.name);
    setTeamCodeInput(t.code);
    setTeamColorInput(t.color || 'bg-emerald-600');
    setTeamMembersInput(t.members || '');
  };

  const handleSaveTeam = async () => {
    if (!isAdmin || !teamModalMode) return;
    const name = teamNameInput.trim();
    if (!name) {
      alert('Nama tim wajib diisi');
      return;
    }
    setIsSavingTeam(true);

    try {
      const isCreate = teamModalMode === 'create';
      const url = isCreate
        ? `/api/p/${encodeURIComponent(slug)}/teams`
        : `/api/p/${encodeURIComponent(slug)}/teams/${editingTeam?.id}`;
      const res = await fetch(url, {
        method: isCreate ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          code: teamCodeInput.trim(),
          color: teamColorInput,
          members: teamMembersInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menyimpan tim');
        return;
      }
      setTeamModalMode(null);
      setEditingTeam(null);
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    } finally {
      setIsSavingTeam(false);
    }
  };

  const handleDeleteTeam = async (t: Team) => {
    if (!isAdmin) return;
    if (!confirm(`Hapus tim "${t.name}"?`)) return;
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/teams/${t.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menghapus tim');
        return;
      }
      await fetchPondokData();
    } catch {
      alert('Gagal terhubung ke server');
    }
  };

  const openSettingsModal = () => {
    if (!isAdmin || !pondok) return;
    setSettingsName(pondok.name);
    setSettingsSubtitle(pondok.subtitle);
    setSettingsPointsWin(pondok.pointsWin);
    setSettingsPointsDraw(pondok.pointsDraw);
    setSettingsPointsLoss(pondok.pointsLoss);
    setShowSettingsModal(true);
  };

  const handleSaveSettings = async () => {
    if (!isAdmin) return;
    setIsSavingSettings(true);
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(slug)}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: settingsName.trim(),
          subtitle: settingsSubtitle.trim(),
          pointsWin: Number(settingsPointsWin),
          pointsDraw: Number(settingsPointsDraw),
          pointsLoss: Number(settingsPointsLoss),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Gagal menyimpan pengaturan liga');
        return;
      }
      setPondok(data.pondok);
      setShowSettingsModal(false);
    } catch {
      alert('Gagal terhubung ke server');
    } finally {
      setIsSavingSettings(false);
    }
  };

  if (isLoading && !pondok && !notFound) {
    return (
      <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col items-center justify-center p-6">
        <Loader2 className="w-8 h-8 text-lime-400 animate-spin mb-3" />
        <p className="text-xs font-semibold text-slate-400">Memuat data liga pondok...</p>
      </div>
    );
  }

  if (notFound || (!isLoading && !pondok)) {
    return (
      <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-[#0b101d] border border-slate-800 rounded-3xl p-6 max-w-sm w-full space-y-4">
          <img src="/favicon.svg" alt="Logo" className="w-12 h-12 rounded-2xl mx-auto" />
          <div>
            <h1 className="text-lg font-black italic uppercase text-white">
              {notFound ? 'Pondok Tidak Ditemukan' : 'Gagal Memuat Liga'}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {loadError || `Halaman liga dengan slug "/${slug}" belum terdaftar.`}
            </p>
          </div>
          <button
            onClick={() => onNavigate('/')}
            className="w-full py-2.5 px-4 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Daftar Pondok
          </button>
        </div>
      </div>
    );
  }

  const currentEdition = getEditionInfo(activeRound);
  const displaySubtitle = [pondok?.subtitle, `${teams.length} Tim`].filter(Boolean).join(' • ');

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 font-sans pb-24 selection:bg-lime-400 selection:text-slate-950">
      <header className="no-print bg-[#0b101d]/95 border-b border-slate-800/80 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => onNavigate('/')}
              title="Daftar Pondok"
              className="p-2 bg-slate-800/70 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700/80 transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src="/favicon.svg"
              alt="Logo Liga Futsal"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl shadow-lg shadow-emerald-500/20 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-sm sm:text-base font-black italic tracking-tight uppercase text-white leading-tight break-words">
                {pondok?.name}
              </h1>
              <p className="text-[11px] sm:text-[10px] text-slate-400 font-medium leading-snug mt-0.5">
                {displaySubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pt-1.5 border-t border-slate-800/60 sm:border-t-0 sm:pt-0">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase shrink-0 bg-emerald-950 text-emerald-400 border border-emerald-800/60">
                <span className="w-1.5 h-1.5 rounded-full bg-lime-400 animate-pulse"></span>
                Live
              </span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 bg-lime-400/15 text-lime-300 border border-lime-400/30">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Admin
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin ? (
                <>
                  <button
                    onClick={openSettingsModal}
                    title="Pengaturan Liga & Poin"
                    className="p-2 bg-slate-800/80 hover:bg-slate-700 text-lime-400 rounded-xl border border-slate-700 transition active:scale-95"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleLogout}
                    title="Logout Admin"
                    className="flex items-center gap-1 px-2.5 py-1.5 sm:py-2 bg-slate-800/80 hover:bg-rose-950/70 text-slate-300 hover:text-rose-300 rounded-xl border border-slate-700 text-[11px] font-bold transition active:scale-95"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setShowLoginModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 sm:py-2 bg-slate-800/80 hover:bg-slate-700 text-slate-200 rounded-xl border border-slate-700 text-[11px] font-bold transition active:scale-95"
                >
                  <LogIn className="w-3.5 h-3.5 text-lime-400" />
                  <span>Login Admin</span>
                </button>
              )}

              <button
                onClick={fetchPondokData}
                title="Refresh Data"
                className="p-1.5 sm:p-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition shrink-0 active:scale-95"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-lime-400' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 mt-3">
        {activeTab === 'standings' && (
          <div className="space-y-3">
            <div className="no-print flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#0b101d] border border-slate-800 p-1 rounded-xl overflow-x-auto no-scrollbar flex-1">
                <button
                  onClick={() => setStandingsFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                    standingsFilter === 'all'
                      ? 'bg-lime-400 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Semua Edisi
                </button>
                {availableRounds.map((r) => {
                  const info = getEditionInfo(r);
                  return (
                    <button
                      key={r}
                      onClick={() => setStandingsFilter(r)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                        standingsFilter === r
                          ? 'bg-lime-400 text-slate-950 shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {info.title}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={handleExportImage}
                  disabled={isExporting || teams.length === 0}
                  title="Simpan sebagai Gambar PNG"
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black rounded-xl shadow transition active:scale-95 disabled:opacity-50"
                >
                  {isExporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageDown className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">Gambar</span>
                </button>
                <button
                  onClick={() => window.print()}
                  title="Cetak / Simpan PDF"
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold rounded-xl border border-slate-700 transition active:scale-95"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">PDF</span>
                </button>
              </div>
            </div>

            {teams.length === 0 ? (
              <div className="text-center py-10 px-4 bg-[#0b101d] border border-dashed border-slate-800 rounded-2xl space-y-3">
                <Users className="w-9 h-9 text-slate-600 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-200">
                    Belum ada tim di {pondok?.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {isAdmin
                      ? 'Tambahkan minimal 2 tim terlebih dahulu pada tab Tim untuk mulai menyusun liga.'
                      : 'Admin pondok belum menambahkan daftar tim untuk liga ini.'}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setActiveTab('teams')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Tim Sekarang
                  </button>
                )}
              </div>
            ) : (
              <div
                ref={standingsPosterRef}
                className="bg-gradient-to-b from-[#0e1526] to-[#080c16] border border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-2xl overflow-hidden relative"
              >
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-lime-400 via-emerald-400 to-cyan-500"></div>

                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3 mb-3 pt-1">
                  <div className="min-w-0 pr-2">
                    <span className="text-[10px] font-black tracking-widest text-lime-400 uppercase block">
                      {standingsFilter === 'all'
                        ? 'KLASEMEN KESELURUHAN'
                        : `KLASEMEN ${getEditionInfo(standingsFilter).title.toUpperCase()}`}
                    </span>
                    <h2 className="text-base sm:text-2xl font-black italic tracking-tight text-white uppercase mt-0.5 leading-tight break-words">
                      {pondok?.name}
                    </h2>
                  </div>
                  <img
                    src="/favicon.svg"
                    alt="Logo Liga Futsal"
                    className="w-10 h-10 rounded-xl shadow-lg shrink-0"
                  />
                </div>

                <div className="grid grid-cols-12 gap-1 px-2 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-800/70">
                  <div className="col-span-1 text-center">#</div>
                  <div className="col-span-6 sm:col-span-5">TIM</div>
                  <div className="col-span-1 text-center">MN</div>
                  <div className="hidden sm:block sm:col-span-2 text-center">M-S-K</div>
                  <div className="col-span-2 sm:col-span-1 text-center">SG</div>
                  <div className="col-span-2 text-center text-lime-400">PTS</div>
                </div>

                <div className="divide-y divide-slate-800/50">
                  {standings.map((row, index) => {
                    const isLeader = index === 0;
                    return (
                      <div
                        key={row.teamId}
                        className={`py-2.5 px-2 transition-colors ${
                          isLeader ? 'bg-emerald-950/25' : ''
                        }`}
                      >
                        <div className="grid grid-cols-12 gap-1 items-center">
                          <div className="col-span-1 flex justify-center">
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${
                                isLeader
                                  ? 'bg-lime-400 text-slate-950'
                                  : index === 1
                                  ? 'bg-emerald-600 text-white'
                                  : index === 2
                                  ? 'bg-cyan-700 text-white'
                                  : 'bg-slate-800/80 text-slate-400'
                              }`}
                            >
                              {index + 1}
                            </span>
                          </div>

                          <div className="col-span-6 sm:col-span-5 flex items-center gap-2 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-lg ${row.team.color} flex items-center justify-center font-black text-[10px] text-white shadow shrink-0`}
                            >
                              {row.team.logoText}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-white text-xs sm:text-sm block truncate">
                                {row.team.name}
                              </span>
                              <span className="sm:hidden text-[10px] text-slate-400 block">
                                {row.won}M {row.drawn}S {row.lost}K &bull; Gol {row.goalsFor}:
                                {row.goalsAgainst}
                              </span>
                            </div>
                          </div>

                          <div className="col-span-1 text-center text-xs font-bold text-slate-300">
                            {row.played}
                          </div>

                          <div className="hidden sm:block sm:col-span-2 text-center text-[11px] font-semibold text-slate-300">
                            {row.won}-{row.drawn}-{row.lost}{' '}
                            <span className="text-slate-500">
                              ({row.goalsFor}:{row.goalsAgainst})
                            </span>
                          </div>

                          <div
                            className={`col-span-2 sm:col-span-1 text-center text-xs font-bold ${
                              row.goalDiff > 0
                                ? 'text-emerald-400'
                                : row.goalDiff < 0
                                ? 'text-rose-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                          </div>

                          <div className="col-span-2 text-center font-black text-sm sm:text-base text-lime-400">
                            {row.points}
                          </div>
                        </div>

                        {row.form.length > 0 && (
                          <div className="mt-1.5 pl-7 sm:pl-9 flex items-center gap-1.5 flex-wrap">
                            {standingsFilter === 'all' ? (
                              row.formByRound.map((group) => (
                                <div
                                  key={group.round}
                                  className="inline-flex items-center gap-0.5 bg-slate-950/80 border border-slate-800/90 px-1.5 py-0.5 rounded-md"
                                >
                                  <span className="text-[9px] font-bold text-slate-500 mr-0.5">
                                    E{group.round}
                                  </span>
                                  {group.results.map((res, i) => (
                                    <span
                                      key={i}
                                      className={`w-3.5 h-3.5 rounded-[3px] flex items-center justify-center text-[8px] font-black ${
                                        res === 'W'
                                          ? 'bg-emerald-400 text-slate-950'
                                          : res === 'D'
                                          ? 'bg-amber-400 text-slate-950'
                                          : 'bg-rose-500 text-white'
                                      }`}
                                    >
                                      {res}
                                    </span>
                                  ))}
                                </div>
                              ))
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <span className="text-[9px] font-bold text-slate-500">POLA:</span>
                                {row.form.map((res, i) => (
                                  <span
                                    key={i}
                                    className={`w-4 h-4 rounded flex items-center justify-center text-[9px] font-black ${
                                      res === 'W'
                                        ? 'bg-emerald-400 text-slate-950'
                                        : res === 'D'
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'bg-rose-500 text-white'
                                    }`}
                                  >
                                    {res}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-emerald-400"></span> W (Menang{' '}
                      {pondok?.pointsWin ?? 3}pt)
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-amber-400"></span> D (Seri{' '}
                      {pondok?.pointsDraw ?? 1}pt)
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-rose-500"></span> L (Kalah{' '}
                      {pondok?.pointsLoss ?? 0}pt)
                    </span>
                  </div>
                  <div className="text-slate-500 font-bold tracking-wider uppercase">
                    OFFICIAL STANDINGS
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'matches' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#0b101d] p-3 rounded-2xl border border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm sm:text-base font-black italic text-white uppercase">
                      {currentEdition.title}
                    </h2>
                    {isAdmin && (
                      <>
                        <button
                          onClick={openEditEditionModal}
                          title="Edit Nama / Tanggal Edisi Ini"
                          className="p-1 hover:bg-slate-800 text-lime-400 rounded-lg transition"
                        >
                          <Settings2 className="w-4 h-4" />
                        </button>
                        {(matches.some((m) => m.round === activeRound) ||
                          editions.some((e) => e.round === activeRound)) && (
                          <button
                            onClick={() => handleDeleteEdition(activeRound)}
                            title="Hapus Edisi Ini"
                            className="flex items-center gap-1 px-2 py-0.5 bg-rose-950/60 hover:bg-rose-600 text-rose-300 hover:text-white rounded-lg border border-rose-800/60 text-[10px] font-bold transition"
                          >
                            <Trash2 className="w-3 h-3" />
                            Hapus
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {currentEdition.dateLabel
                      ? `Tanggal: ${currentEdition.dateLabel}`
                      : isAdmin
                      ? 'Ketuk ikon gear untuk atur tanggal'
                      : 'Jadwal & hasil pertandingan resmi'}
                  </p>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={openAddSingleMatchModal}
                    disabled={teams.length < 2}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition active:scale-95 disabled:opacity-50"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-lime-400" />
                    + Laga
                  </button>
                  <button
                    onClick={handleAddNewEdition}
                    disabled={teams.length < 2}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black shadow-lg shadow-lime-400/20 transition whitespace-nowrap active:scale-95 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {roundRobinMatchCount > 0
                      ? `+ Edisi (${roundRobinMatchCount} Laga)`
                      : '+ Edisi'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#0b101d] border border-slate-800 p-1.5 rounded-2xl overflow-x-auto no-scrollbar">
              {availableRounds.map((round) => {
                const info = getEditionInfo(round);
                return (
                  <button
                    key={round}
                    onClick={() => setSelectedRound(round)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 ${
                      activeRound === round
                        ? 'bg-lime-400 text-slate-950 font-black shadow'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    {info.title}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {sortedSelectedRoundMatches.map((match, idx) => {
                const home = getTeam(match.homeTeamId);
                const away = getTeam(match.awayTeamId);
                const isFinished = match.status === 'finished';

                return (
                  <div
                    key={match.id}
                    className="bg-[#0b101d] border border-slate-800/90 rounded-2xl p-3 flex flex-col justify-between hover:border-slate-700 transition shadow-lg"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2 pb-1.5 border-b border-slate-800/70">
                      <span className="font-semibold text-slate-400 flex items-center gap-1 truncate max-w-[65%]">
                        <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                        {match.matchDate || `Laga ${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                            isFinished
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/60'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {isFinished ? 'Selesai' : 'Belum'}
                        </span>
                        {isAdmin && (
                          <button
                            onClick={() => handleDeleteMatch(match.id)}
                            title="Hapus Laga"
                            className="text-slate-500 hover:text-rose-400 p-0.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between py-1.5">
                      <div className="flex-1 flex flex-col items-center text-center px-1">
                        <div
                          className={`w-10 h-10 rounded-xl ${home.color} flex items-center justify-center font-black text-white text-xs shadow-md mb-1`}
                        >
                          {home.logoText}
                        </div>
                        <span className="font-bold text-xs text-white line-clamp-1">{home.name}</span>
                      </div>

                      <div className="px-2 shrink-0">
                        {isFinished ? (
                          <div className="flex items-center gap-1.5 text-xl font-black bg-slate-950 px-3 py-1 rounded-xl border border-slate-800">
                            <span className="text-white">{match.homeScore}</span>
                            <span className="text-slate-600">-</span>
                            <span className="text-white">{match.awayScore}</span>
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-black text-[10px] text-slate-400">
                            VS
                          </div>
                        )}
                      </div>

                      <div className="flex-1 flex flex-col items-center text-center px-1">
                        <div
                          className={`w-10 h-10 rounded-xl ${away.color} flex items-center justify-center font-black text-white text-xs shadow-md mb-1`}
                        >
                          {away.logoText}
                        </div>
                        <span className="font-bold text-xs text-white line-clamp-1">{away.name}</span>
                      </div>
                    </div>

                    {match.events && match.events.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[10px] text-slate-300">
                        <div className="space-y-0.5 text-left">
                          {match.events
                            .filter((ev) => ev.teamId === match.homeTeamId)
                            .map((ev) => (
                              <div key={ev.id} className="truncate">
                                ⚽ <strong className="text-slate-200">{ev.playerName}</strong>
                              </div>
                            ))}
                        </div>
                        <div className="space-y-0.5 text-right">
                          {match.events
                            .filter((ev) => ev.teamId === match.awayTeamId)
                            .map((ev) => (
                              <div key={ev.id} className="truncate">
                                <strong className="text-slate-200">{ev.playerName}</strong> ⚽
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {isAdmin && (
                      <button
                        onClick={() => openEditModal(match)}
                        className="mt-2.5 w-full py-2 px-2 rounded-xl bg-slate-800 hover:bg-lime-400 hover:text-slate-950 text-slate-200 text-xs font-bold border border-slate-700 transition flex items-center justify-center gap-1 active:scale-95"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {isFinished ? 'Koreksi Hasil' : 'Input Hasil Laga'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {sortedSelectedRoundMatches.length === 0 && (
              <div className="text-center py-8 bg-[#0b101d] border border-dashed border-slate-800 rounded-2xl p-4">
                <Calendar className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-300">
                  {teams.length < 2
                    ? 'Belum ada tim yang cukup (minimal 2 tim) untuk membuat jadwal.'
                    : `Belum ada laga di ${currentEdition.title}`}
                </p>
                {isAdmin && teams.length >= 2 && (
                  <div className="flex items-center justify-center gap-2 mt-3">
                    <button
                      onClick={openAddSingleMatchModal}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700"
                    >
                      + Tambah Laga
                    </button>
                    <button
                      onClick={handleAddNewEdition}
                      className="px-3 py-1.5 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl"
                    >
                      + Generate {roundRobinMatchCount} Laga
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'teams' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-black italic text-white uppercase flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-lime-400" />
                  Data Tim & Anggota Santri
                </h2>
                <p className="text-[11px] text-slate-400">
                  {isAdmin
                    ? 'Tambah, edit, atau hapus tim beserta daftar nama santri'
                    : `Daftar tim dan anggota santri di ${pondok?.name}`}
                </p>
              </div>
              {isAdmin && (
                <button
                  onClick={openCreateTeamModal}
                  className="flex items-center gap-1 px-3 py-2 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black shadow-lg shadow-lime-400/20 transition active:scale-95 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  + Tim
                </button>
              )}
            </div>

            {teams.length === 0 ? (
              <div className="text-center py-10 px-4 bg-[#0b101d] border border-dashed border-slate-800 rounded-2xl space-y-3">
                <Users className="w-9 h-9 text-slate-600 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-200">Belum ada tim terdaftar</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {isAdmin
                      ? 'Tambahkan minimal 2 tim terlebih dahulu sebelum membuat jadwal pertandingan.'
                      : 'Admin pondok belum menambahkan tim.'}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={openCreateTeamModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-lime-400 hover:bg-lime-300 text-slate-950 text-xs font-black rounded-xl"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Tim Pertama
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {teams.map((team) => {
                  const members = getMemberList(team.members);
                  return (
                    <div
                      key={team.id}
                      className="bg-[#0b101d] border border-slate-800 rounded-2xl p-3.5 flex flex-col justify-between shadow-lg"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-800/80 gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl ${team.color} flex items-center justify-center font-black text-white text-xs shadow-md shrink-0`}
                            >
                              {team.logoText}
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-bold text-white text-sm truncate">{team.name}</h3>
                              <span className="text-[10px] text-slate-400">{team.code}</span>
                            </div>
                          </div>

                          {isAdmin && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => openEditTeamModal(team)}
                                className="px-2.5 py-1 bg-slate-800 hover:bg-lime-400 hover:text-slate-950 text-slate-300 rounded-lg text-xs font-bold border border-slate-700 transition"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteTeam(team)}
                                title="Hapus Tim"
                                className="p-1.5 bg-rose-950/60 hover:bg-rose-600 text-rose-300 hover:text-white rounded-lg border border-rose-800/60 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1 mb-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Anggota ({members.length} Santri):
                          </span>
                          {members.length === 0 ? (
                            <p className="text-xs text-slate-600 italic">
                              Belum ada anggota terdaftar
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pt-0.5">
                              {members.map((m, idx) => (
                                <span
                                  key={idx}
                                  className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md text-[11px] text-slate-300"
                                >
                                  {m}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {isAdmin && (
                        <button
                          onClick={() => openEditTeamModal(team)}
                          className="w-full mt-2 py-1.5 text-xs font-bold text-lime-400 bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-800/50 rounded-xl transition"
                        >
                          + Tambah / Edit Nama Santri
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'topscorer' && (
          <div className="space-y-3">
            <div className="flex items-center gap-1 bg-[#0b101d] border border-slate-800 p-1 rounded-xl overflow-x-auto no-scrollbar">
              <button
                onClick={() => setTopScorerFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                  topScorerFilter === 'all'
                    ? 'bg-lime-400 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Semua Edisi
              </button>
              {availableRounds.map((r) => {
                const info = getEditionInfo(r);
                return (
                  <button
                    key={r}
                    onClick={() => setTopScorerFilter(r)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                      topScorerFilter === r
                        ? 'bg-lime-400 text-slate-950 shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {info.title}
                  </button>
                );
              })}
            </div>

            <div className="bg-[#0b101d] border border-slate-800 rounded-2xl p-4 shadow-2xl">
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-800/80">
                <h3 className="font-black italic text-white text-base flex items-center gap-2 uppercase">
                  <Flame className="w-4 h-4 text-amber-400" />
                  Top Scorer{' '}
                  {topScorerFilter === 'all'
                    ? 'Liga'
                    : getEditionInfo(topScorerFilter).title}
                </h3>
              </div>

              <div className="divide-y divide-slate-800/60">
                {topScorers.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-500">
                    Belum ada gol tercatat pada filter ini
                  </div>
                ) : (
                  topScorers.map((sc, idx) => (
                    <div key={sc.key} className="py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-black shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-950'
                              : idx === 2
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div
                          className={`w-7 h-7 rounded-lg ${sc.teamColor} flex items-center justify-center font-black text-[10px] text-white shrink-0`}
                        >
                          {sc.teamLogoText}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white text-sm truncate">{sc.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{sc.teamName}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <span className="text-lg font-black text-lime-400">{sc.goals}</span>
                        <span className="text-[10px] text-slate-500 ml-1">Gol</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <nav className="no-print fixed bottom-0 inset-x-0 z-40 bg-[#0b101d]/95 border-t border-slate-800 backdrop-blur-md">
        <div className="max-w-3xl mx-auto grid grid-cols-4 h-16">
          <button
            onClick={() => setActiveTab('standings')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
              activeTab === 'standings' ? 'text-lime-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart2 className={`w-5 h-5 ${activeTab === 'standings' ? 'scale-110' : ''}`} />
            <span>Klasemen</span>
          </button>

          <button
            onClick={() => setActiveTab('matches')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
              activeTab === 'matches' ? 'text-lime-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calendar className={`w-5 h-5 ${activeTab === 'matches' ? 'scale-110' : ''}`} />
            <span>Jadwal</span>
          </button>

          <button
            onClick={() => setActiveTab('teams')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
              activeTab === 'teams' ? 'text-lime-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className={`w-5 h-5 ${activeTab === 'teams' ? 'scale-110' : ''}`} />
            <span>Tim</span>
          </button>

          <button
            onClick={() => setActiveTab('topscorer')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
              activeTab === 'topscorer' ? 'text-lime-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className={`w-5 h-5 ${activeTab === 'topscorer' ? 'scale-110' : ''}`} />
            <span>Top Skor</span>
          </button>
        </div>
      </nav>

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        title={`Admin ${pondok?.name || ''}`}
        subtitle="Login dengan akun admin pondok ini untuk mengaktifkan mode kelola"
        onSuccess={(user) => {
          onAuthChange(user);
          setShowLoginModal(false);
          if (user.slug && user.pondokId !== pondok?.id && user.role !== 'superadmin') {
            onNavigate(`/${user.slug}`);
          }
        }}
      />

      {isAdmin && editingMatch && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-[#0b101d] border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black italic text-white text-sm uppercase">Input Hasil Laga</h3>
                <p className="text-[11px] text-slate-400">{currentEdition.title}</p>
              </div>
              <button
                onClick={() => setEditingMatch(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 space-y-3.5 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-2 bg-slate-950 p-3 rounded-2xl border border-slate-800">
                <div className="flex flex-col items-center">
                  <span className="font-bold text-xs text-white mb-1.5 text-center line-clamp-1">
                    {getTeam(editingMatch.homeTeamId).name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHomeScoreInput((p) => Math.max(0, p - 1));
                        setActiveTeamTabInModal('home');
                      }}
                      className="w-9 h-9 rounded-xl bg-slate-800 active:bg-slate-700 text-white flex items-center justify-center"
                    >
                      <MinusCircle className="w-5 h-5" />
                    </button>
                    <span className="w-9 text-center text-2xl font-black text-lime-400">
                      {homeScoreInput}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHomeScoreInput((p) => p + 1);
                        setActiveTeamTabInModal('home');
                      }}
                      className="w-9 h-9 rounded-xl bg-lime-400 active:bg-lime-300 text-slate-950 flex items-center justify-center"
                    >
                      <PlusCircle className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-center border-l border-slate-800 pl-2">
                  <span className="font-bold text-xs text-white mb-1.5 text-center line-clamp-1">
                    {getTeam(editingMatch.awayTeamId).name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAwayScoreInput((p) => Math.max(0, p - 1));
                        setActiveTeamTabInModal('away');
                      }}
                      className="w-9 h-9 rounded-xl bg-slate-800 active:bg-slate-700 text-white flex items-center justify-center"
                    >
                      <MinusCircle className="w-5 h-5" />
                    </button>
                    <span className="w-9 text-center text-2xl font-black text-lime-400">
                      {awayScoreInput}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAwayScoreInput((p) => p + 1);
                        setActiveTeamTabInModal('away');
                      }}
                      className="w-9 h-9 rounded-xl bg-lime-400 active:bg-lime-300 text-slate-950 flex items-center justify-center"
                    >
                      <PlusCircle className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-300 block">
                  ⚽ Siapa pencetak gol? (Ketuk nama santri):
                </span>

                <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveTeamTabInModal('home')}
                    className={`flex-1 py-1 rounded-lg text-xs font-bold transition truncate px-1 ${
                      activeTeamTabInModal === 'home'
                        ? 'bg-lime-400 text-slate-950 shadow'
                        : 'text-slate-400'
                    }`}
                  >
                    {getTeam(editingMatch.homeTeamId).name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTeamTabInModal('away')}
                    className={`flex-1 py-1 rounded-lg text-xs font-bold transition truncate px-1 ${
                      activeTeamTabInModal === 'away'
                        ? 'bg-lime-400 text-slate-950 shadow'
                        : 'text-slate-400'
                    }`}
                  >
                    {getTeam(editingMatch.awayTeamId).name}
                  </button>
                </div>

                <div
                  key={activeTeamTabInModal}
                  className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800"
                >
                  {(() => {
                    const activeTeamId =
                      activeTeamTabInModal === 'home'
                        ? editingMatch.homeTeamId
                        : editingMatch.awayTeamId;
                    const members = getMemberList(getTeam(activeTeamId).members);

                    if (members.length === 0) {
                      return (
                        <p className="text-[11px] text-slate-500 italic text-center py-1">
                          Belum ada nama santri di tim ini. Ketik nama langsung di bawah.
                        </p>
                      );
                    }

                    return (
                      <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                        {members.map((m, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleAddGoalByMember(activeTeamId, m)}
                            className="flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-lime-400 hover:text-slate-950 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition active:scale-95"
                          >
                            <UserCheck className="w-3 h-3 text-lime-400" />+ {m}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="mt-2 pt-2 border-t border-slate-800 flex gap-1">
                    <input
                      type="text"
                      placeholder="Atau ketik nama santri..."
                      value={customGoalName}
                      onChange={(e) => setCustomGoalName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const activeTeamId =
                            activeTeamTabInModal === 'home'
                              ? editingMatch.homeTeamId
                              : editingMatch.awayTeamId;
                          handleAddGoalByMember(activeTeamId, customGoalName);
                        }
                      }}
                      className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-lime-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const activeTeamId =
                          activeTeamTabInModal === 'home'
                            ? editingMatch.homeTeamId
                            : editingMatch.awayTeamId;
                        handleAddGoalByMember(activeTeamId, customGoalName);
                      }}
                      className="px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shrink-0"
                    >
                      + Gol
                    </button>
                  </div>
                </div>

                {tempEvents.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <span className="text-[10px] font-bold text-slate-400 block">
                      Gol Laga Ini:
                    </span>
                    <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                      {tempEvents.map((ev, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-xs text-slate-200"
                        >
                          ⚽ <strong>{ev.playerName}</strong>
                          <span className="text-[10px] text-lime-400 font-bold">
                            (
                            {ev.teamId === editingMatch.homeTeamId
                              ? getTeam(editingMatch.homeTeamId).code
                              : getTeam(editingMatch.awayTeamId).code}
                            )
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveGoal(i)}
                            className="text-rose-400 hover:text-rose-300 ml-1 font-bold"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditingMatch(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveMatchScore}
                className="px-4 py-1.5 rounded-xl text-xs font-black bg-lime-400 hover:bg-lime-300 text-slate-950 shadow-lg shadow-lime-400/20 flex items-center gap-1 disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {isSaving ? 'Menyimpan...' : 'Simpan Skor'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && showAddSingleMatchModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#0b101d] border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-black italic text-white text-sm uppercase">
                  Tambah Laga Satuan
                </h3>
                <p className="text-[11px] text-slate-400">Untuk {currentEdition.title}</p>
              </div>
              <button
                onClick={() => setShowAddSingleMatchModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Keterangan / Jam Laga
                </label>
                <input
                  type="text"
                  placeholder="Misal: Laga 16 / Match Sore"
                  value={singleMatchLabel}
                  onChange={(e) => setSingleMatchLabel(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs outline-none focus:border-lime-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Tim 1 (Home)
                  </label>
                  <select
                    value={singleMatchHomeId}
                    onChange={(e) => setSingleMatchHomeId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs outline-none focus:border-lime-400"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Tim 2 (Away)
                  </label>
                  <select
                    value={singleMatchAwayId}
                    onChange={(e) => setSingleMatchAwayId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs outline-none focus:border-lime-400"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddSingleMatchModal(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAddSingleMatch}
                className="px-4 py-1.5 rounded-xl text-xs font-black bg-lime-400 hover:bg-lime-300 text-slate-950 shadow-lg"
              >
                Tambahkan Laga
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && showEditEditionModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#0b101d] border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-black italic text-white text-sm uppercase">
                  Atur Nama & Tanggal Edisi
                </h3>
                <p className="text-[11px] text-slate-400">Edisi {activeRound}</p>
              </div>
              <button
                onClick={() => setShowEditEditionModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Nama / Judul Edisi
                </label>
                <input
                  type="text"
                  placeholder="Misal: Edisi 1 (Agustus)"
                  value={editionTitleInput}
                  onChange={(e) => setEditionTitleInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white text-xs focus:border-lime-400 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Tanggal Pelaksanaan
                </label>
                <input
                  type="text"
                  placeholder="Misal: Ahad, 15 Agustus 2026"
                  value={editionDateInput}
                  onChange={(e) => setEditionDateInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white text-xs focus:border-lime-400 outline-none"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEditEditionModal(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingEdition}
                onClick={handleSaveEditionInfo}
                className="px-4 py-1.5 rounded-xl text-xs font-black bg-lime-400 hover:bg-lime-300 text-slate-950 shadow-lg disabled:opacity-50"
              >
                {isSavingEdition ? 'Menyimpan...' : 'Simpan Info'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && teamModalMode && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#0b101d] border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black italic text-white text-sm uppercase">
                  {teamModalMode === 'create' ? 'Tambah Tim Baru' : 'Edit Data Tim & Anggota'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Atur nama tim, warna badge, dan daftar santri
                </p>
              </div>
              <button
                onClick={() => {
                  setTeamModalMode(null);
                  setEditingTeam(null);
                }}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Nama Tim / Grup
                  </label>
                  <input
                    type="text"
                    value={teamNameInput}
                    onChange={(e) => setTeamNameInput(e.target.value)}
                    placeholder="Misal: Al-Fatih"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs focus:border-lime-400 outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Kode</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={teamCodeInput}
                    onChange={(e) => setTeamCodeInput(e.target.value.toUpperCase())}
                    placeholder="ALF"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs focus:border-lime-400 outline-none uppercase font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Warna Badge Tim
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {TEAM_COLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTeamColorInput(opt.value)}
                      title={opt.label}
                      className={`h-8 rounded-xl ${opt.value} flex items-center justify-center text-[10px] font-black text-white transition ${
                        teamColorInput === opt.value
                          ? 'ring-2 ring-lime-400 ring-offset-2 ring-offset-[#0b101d] scale-105'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {teamColorInput === opt.value ? '✓' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Daftar Nama Santri / Anggota
                </label>
                <textarea
                  rows={4}
                  value={teamMembersInput}
                  onChange={(e) => setTeamMembersInput(e.target.value)}
                  placeholder="Ketik nama santri (pisahkan dengan koma atau baris baru).&#10;Contoh:&#10;Ahmad, Zaid, Umar, Ali, Haikal"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs focus:border-lime-400 outline-none leading-relaxed"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Nama santri ini akan muncul sebagai tombol cepat saat input gol!
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setTeamModalMode(null);
                  setEditingTeam(null);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingTeam}
                onClick={handleSaveTeam}
                className="px-4 py-1.5 rounded-xl text-xs font-black bg-lime-400 hover:bg-lime-300 text-slate-950 shadow-lg disabled:opacity-50"
              >
                {isSavingTeam ? 'Menyimpan...' : teamModalMode === 'create' ? 'Tambah Tim' : 'Simpan Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && showSettingsModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#0b101d] border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-black italic text-white text-sm uppercase">
                  Pengaturan Liga Pondok
                </h3>
                <p className="text-[11px] text-slate-400">/{pondok?.slug}</p>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Nama Liga / Pondok
                </label>
                <input
                  type="text"
                  value={settingsName}
                  onChange={(e) => setSettingsName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white text-xs focus:border-lime-400 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Subtitle Header
                </label>
                <input
                  type="text"
                  value={settingsSubtitle}
                  onChange={(e) => setSettingsSubtitle(e.target.value)}
                  placeholder="Kompetisi Santri • ±5 Menit/Laga"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white text-xs focus:border-lime-400 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Aturan Poin Klasemen
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">Menang (W)</span>
                    <input
                      type="number"
                      min={0}
                      value={settingsPointsWin}
                      onChange={(e) => setSettingsPointsWin(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs text-center font-bold focus:border-lime-400 outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">Seri (D)</span>
                    <input
                      type="number"
                      min={0}
                      value={settingsPointsDraw}
                      onChange={(e) => setSettingsPointsDraw(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs text-center font-bold focus:border-lime-400 outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">Kalah (L)</span>
                    <input
                      type="number"
                      min={0}
                      value={settingsPointsLoss}
                      onChange={(e) => setSettingsPointsLoss(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs text-center font-bold focus:border-lime-400 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingSettings}
                onClick={handleSaveSettings}
                className="px-4 py-1.5 rounded-xl text-xs font-black bg-lime-400 hover:bg-lime-300 text-slate-950 shadow-lg disabled:opacity-50"
              >
                {isSavingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
