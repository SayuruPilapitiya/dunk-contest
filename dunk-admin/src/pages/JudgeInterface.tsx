import { useState, useEffect, useCallback } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';

interface Round {
  id: string;
  name: string;
  active: boolean;
  current_player_id: string | null;
}
interface Player {
  id: string;
  name: string;
}

export default function JudgeInterface() {
  const { roundId: paramRoundId } = useParams<{ roundId?: string }>();
  const location = useLocation();
  const judgeNum = new URLSearchParams(location.search).get('n') || '';
  const judgeLabel = judgeNum ? `Judge ${judgeNum}` : 'Judge Panel';
  const [score, setScore] = useState<number>(40);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [activeRound, setActiveRound] = useState<Round | null>(null);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch the active round — either from URL param or from DB (active = true)
  const fetchActiveRound = useCallback(async () => {
    let query = supabase.from('rounds').select('*');
    if (paramRoundId) {
      // If a roundId was given in the URL, use that specific round
      query = query.eq('id', paramRoundId);
    } else {
      // Otherwise follow whichever round the admin marked active
      query = query.eq('active', true);
    }
    const { data } = await query.single();
    if (data) setActiveRound(data as Round);
    setLoading(false);
  }, [paramRoundId]);

  // Subscribe to rounds table — reruns when admin switches active round
  useEffect(() => {
    fetchActiveRound();
    const ts = Date.now();
    const sub = supabase
      .channel(`judge_rounds_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds' }, fetchActiveRound)
      .subscribe();
    return () => { supabase.removeChannel(sub); };
  }, [fetchActiveRound]);

  // Fetch current player whenever activeRound changes
  useEffect(() => {
    if (!activeRound?.current_player_id) { setCurrentPlayer(null); return; }
    supabase.from('players').select('*').eq('id', activeRound.current_player_id).single()
      .then(({ data }) => setCurrentPlayer(data as Player | null));
  }, [activeRound?.current_player_id]);

  // Reset form when player changes
  useEffect(() => {
    setSubmitted(false);
    setScore(40);
  }, [activeRound?.current_player_id]);

  // Reset when admin clears live scores (DELETE event on live_scores)
  useEffect(() => {
    if (!activeRound?.id || !activeRound?.current_player_id) return;
    const ts = Date.now();
    const sub = supabase
      .channel(`judge_live_${ts}`)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'live_scores' },
        async () => {
          const { data } = await supabase
            .from('live_scores').select('id')
            .eq('round_id', activeRound.id)
            .eq('player_id', activeRound.current_player_id!)
            .limit(1);
          if (!data || data.length === 0) { setSubmitted(false); setScore(40); }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(sub); };
  }, [activeRound?.id, activeRound?.current_player_id]);

  const handleSubmit = async () => {
    if (!currentPlayer || !activeRound) return;
    const { error } = await supabase.from('live_scores').insert({
      round_id: activeRound.id,
      player_id: currentPlayer.id,
      score,
      // Store which judge submitted so TV can display "Judge N" correctly
      judge_number: judgeNum ? parseInt(judgeNum) : null,
    });
    if (!error) setSubmitted(true);
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="w-12 h-12 border-4 border-zinc-800 border-t-orange-500 rounded-full animate-spin" />
    </div>
  );

  if (!activeRound) return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 text-zinc-500">
      <div className="text-6xl">⏳</div>
      <p className="text-lg font-semibold">No active round yet</p>
      <p className="text-sm">Waiting for the admin to start a round...</p>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 bg-zinc-950 min-h-[calc(100vh-73px)]">
      <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl flex flex-col text-center">

        <div className="text-zinc-500 text-xs font-bold tracking-widest uppercase mb-1">{judgeLabel}</div>
        <div className="text-zinc-600 text-xs mb-4">{activeRound.name}</div>

        {currentPlayer ? (
          <>
            <h1 className="text-3xl font-black text-white mb-2">{currentPlayer.name}</h1>
            <p className="text-zinc-400 mb-8 pb-8 border-b border-dashed border-zinc-800">is dunking right now!</p>

            {submitted ? (
              <div className="py-12">
                <div className="w-24 h-24 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6 border border-green-500/50">
                  <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Score Submitted!</h3>
                <p className="text-zinc-400 text-sm">Waiting for the next player...</p>
              </div>
            ) : (
              <div className="flex flex-col gap-8">
                <div className="text-8xl font-black text-orange-500 tabular-nums tracking-tighter">{score}</div>

                <input
                  type="range" min="0" max="50" value={score}
                  onChange={(e) => setScore(Number(e.target.value))}
                  className="w-full h-4 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                />

                <div className="grid grid-cols-5 gap-2">
                  {[30, 35, 40, 45, 50].map(p => (
                    <button key={p} onClick={() => setScore(p)}
                      className={`py-3 rounded-lg text-lg font-bold transition-colors ${score === p ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'}`}>
                      {p}
                    </button>
                  ))}
                </div>

                <button onClick={handleSubmit}
                  className="w-full mt-4 bg-gradient-to-r from-orange-500 to-rose-500 text-white py-5 rounded-2xl font-black text-2xl shadow-[0_0_30px_rgba(249,115,22,0.4)] active:scale-95 transition-transform">
                  SUBMIT
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="py-20 flex flex-col items-center justify-center">
            <div className="w-16 h-16 border-4 border-zinc-800 border-t-orange-500 rounded-full animate-spin mb-6" />
            <h3 className="text-xl font-bold text-white mb-2">Waiting for Player</h3>
            <p className="text-zinc-500 text-sm max-w-[200px]">The admin hasn't selected a dunker yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
