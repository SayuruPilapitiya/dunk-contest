import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';

interface Round { id: string; name: string; active: boolean; current_player_id: string | null; }
interface Player { id: string; name: string; }
interface Score { id: string; player_id: string; average_score: number; }
interface LiveScore { id: string; score: number; created_at: string; judge_number: number | null; }

export default function TVLeaderboard() {
  const { roundId: paramRoundId } = useParams<{ roundId?: string }>();
  const [activeRound, setActiveRound] = useState<Round | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [finalScores, setFinalScores] = useState<Score[]>([]);
  const [liveScores, setLiveScores] = useState<LiveScore[]>([]);
  const [loading, setLoading] = useState(true);

  // ── STEP 1: Fetch active round (mirrors JudgeInterface exactly) ────────────
  const fetchActiveRound = useCallback(async () => {
    let q = supabase.from('rounds').select('*');
    q = paramRoundId ? q.eq('id', paramRoundId) : q.eq('active', true);
    const { data } = await q.single();
    if (data) setActiveRound(data as Round);
    setLoading(false);
  }, [paramRoundId]);

  // Subscribe to rounds — use payload data DIRECTLY to avoid stale DB re-queries
  useEffect(() => {
    fetchActiveRound();
    const ts = Date.now();
    const sub = supabase
      .channel(`tv_rounds_${ts}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rounds' }, (payload) => {
        const updated = payload.new as Round;
        if (paramRoundId) {
          // Fixed-round mode: update if this is our round
          if (updated.id === paramRoundId) setActiveRound(updated);
        } else {
          // Active-round mode: switch to whichever round just became active
          if (updated.active === true) setActiveRound(updated);
        }
        setLoading(false);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rounds' }, fetchActiveRound)
      .subscribe();
    return () => { supabase.removeChannel(sub); };
  }, [fetchActiveRound, paramRoundId]);

  // ── STEP 2: All players (fetch once) ──────────────────────────────────────
  useEffect(() => {
    supabase.from('players').select('*').order('name')
      .then(({ data }) => data && setPlayers(data as Player[]));
  }, []);

  // ── STEP 3: Final scores — react to active round (mirrors judge player fetch) ──
  const fetchFinalScores = useCallback(async () => {
    if (!activeRound?.id) { setFinalScores([]); return; }
    const { data } = await supabase.from('scores').select('*').eq('round_id', activeRound.id);
    if (data) setFinalScores(data as Score[]);
  }, [activeRound?.id]);

  useEffect(() => {
    fetchFinalScores();
    const ts = Date.now();
    const sub = supabase
      .channel(`tv_scores_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scores' }, fetchFinalScores)
      .subscribe();
    return () => { supabase.removeChannel(sub); };
  }, [fetchFinalScores]);

  // ── STEP 4: Live scores — react to current player (mirrors judge live fetch) ─
  const fetchLiveScores = useCallback(async () => {
    if (!activeRound?.id || !activeRound?.current_player_id) { setLiveScores([]); return; }
    const { data } = await supabase
      .from('live_scores').select('*')
      .eq('round_id', activeRound.id)
      .eq('player_id', activeRound.current_player_id)
      .order('created_at', { ascending: true });
    if (data) setLiveScores(data as LiveScore[]);
    else setLiveScores([]);
  }, [activeRound?.id, activeRound?.current_player_id]);

  useEffect(() => {
    fetchLiveScores();
    const ts = Date.now();
    const sub = supabase
      .channel(`tv_live_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_scores' }, fetchLiveScores)
      .subscribe();
    return () => { supabase.removeChannel(sub); };
  }, [fetchLiveScores]);

  // ── Derived values ─────────────────────────────────────────────────────────
  const sortedLiveScores = [...liveScores].sort((a, b) => {
    if (a.judge_number !== null && b.judge_number !== null) return a.judge_number - b.judge_number;
    if (a.judge_number !== null) return -1;
    if (b.judge_number !== null) return 1;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  const liveAverage = liveScores.length > 0
    ? (liveScores.reduce((a, b) => a + b.score, 0) / liveScores.length).toFixed(2)
    : null;

  const sortedFinalScores = [...finalScores].sort((a, b) => b.average_score - a.average_score);
  const currentPlayer = activeRound?.current_player_id
    ? players.find(p => p.id === activeRound.current_player_id) ?? null
    : null;

  if (loading) return (
    <div className="min-h-screen bg-black flex items-center justify-center">
      <div className="w-16 h-16 border-4 border-zinc-800 border-t-orange-500 rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col font-sans overflow-hidden">

      {/* TOP: Round Name */}
      <div className="text-center py-6 border-b border-zinc-800 bg-zinc-900 shrink-0">
        <p className="text-zinc-500 text-xs tracking-widest uppercase font-bold mb-1">Round</p>
        <h1 className="text-4xl font-black tracking-tight text-white">
          {activeRound?.name || 'No Active Round'}
        </h1>
      </div>

      {/* BODY: Left + Right */}
      <div className="flex flex-1 overflow-hidden">

        {/* LEFT: Current Dunker + Judge Scores + Average */}
        <div className="w-1/2 flex flex-col justify-center p-12 border-r border-zinc-800">
          {currentPlayer ? (
            <>
              <h2 className="text-6xl xl:text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-zinc-400 mb-6 leading-tight pb-4">
                {currentPlayer.name}
              </h2>

              <div className="space-y-3 mb-10">
                {sortedLiveScores.length === 0 ? (
                  <p className="text-zinc-600 text-xl animate-pulse">Waiting for scores...</p>
                ) : (
                  sortedLiveScores.map((s) => (
                    <div key={s.id} className="flex items-center gap-4">
                      <span className="text-zinc-500 text-xl font-semibold w-24">
                        {s.judge_number !== null ? `Judge ${s.judge_number}` : 'Judge'}
                      </span>
                      <span className="text-2xl font-bold text-orange-400 w-10">{s.score}</span>
                      <div className="flex-1 bg-zinc-800 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-orange-500 to-rose-500 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${(s.score / 50) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {liveAverage && (
                <div className="border-t border-zinc-800 pt-8">
                  <div className="flex items-baseline gap-4">
                    <span className="text-zinc-500 text-xl uppercase tracking-widest font-bold">Average</span>
                    <span className="text-7xl font-black text-orange-500 tabular-nums">{liveAverage}</span>
                    <span className="text-zinc-600 text-2xl">/ 50</span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-zinc-700 text-3xl font-bold uppercase tracking-widest animate-pulse">
              {activeRound ? 'Waiting for next player...' : 'No active round'}
            </div>
          )}
        </div>

        {/* RIGHT: Leaderboard */}
        <div className="w-1/2 flex flex-col p-12">
          <h3 className="text-3xl font-black mb-8 tracking-tight text-zinc-300 uppercase">Leaderboard</h3>
          <div className="space-y-3 overflow-y-auto flex-1 pr-2">
            {sortedFinalScores.length === 0 ? (
              <div className="p-8 border-2 border-dashed border-zinc-800 rounded-3xl text-zinc-700 text-xl text-center font-bold uppercase tracking-wider">
                No finalized scores yet
              </div>
            ) : (
              sortedFinalScores.map((fs, i) => {
                const p = players.find(x => x.id === fs.player_id);
                const rankColor = i === 0 ? 'text-yellow-400' : i === 1 ? 'text-zinc-300' : i === 2 ? 'text-amber-600' : 'text-zinc-600';
                const rowBg = i === 0
                  ? 'bg-gradient-to-r from-orange-500/15 to-transparent border-l-4 border-orange-500'
                  : i === 1 ? 'bg-zinc-900/60 border-l-4 border-zinc-500'
                  : i === 2 ? 'bg-zinc-900/40 border-l-4 border-amber-700'
                  : 'bg-zinc-900/20';
                return (
                  <div key={fs.id} className={`flex items-center gap-4 px-6 py-4 rounded-xl ${rowBg}`}>
                    <span className={`text-3xl font-black w-10 ${rankColor}`}>{i + 1}</span>
                    <span className={`flex-1 text-2xl font-bold ${i === 0 ? 'text-white' : 'text-zinc-300'}`}>
                      {p?.name || '—'}
                    </span>
                    <span className={`text-3xl font-black tabular-nums ${i === 0 ? 'text-orange-400' : 'text-zinc-400'}`}>
                      {fs.average_score}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
