import { useState } from 'react';
import { useAdminData } from '../hooks/useAdminData';
import { useLiveScoring } from '../hooks/useLiveScoring';
import { supabase } from '../lib/supabase';
import { Settings, Plus, Users, Play, Target, RefreshCw, CheckCircle, Trash2 } from 'lucide-react';

export default function AdminDashboard() {
  const { 
    rounds, players, activeRoundId, setActiveRoundId, activeRound, 
    playersInActiveRound, loading 
  } = useAdminData();

  const current_player_id = activeRound?.current_player_id || null;
  
  const { liveScores, finalScores } = useLiveScoring(activeRoundId, current_player_id);

  const [newRoundName, setNewRoundName] = useState('');
  const [newPlayerName, setNewPlayerName] = useState('');
  const [feedback, setFeedback] = useState<{ msg: string; ok: boolean } | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);

  const showFeedback = (msg: string, ok: boolean) => {
    setFeedback({ msg, ok });
    setTimeout(() => setFeedback(null), 3000);
  };
  
  const handleCreateRound = async () => {
    if (!newRoundName.trim()) return;
    const { data, error } = await supabase.from('rounds').insert({ name: newRoundName }).select().single();
    if (error) { console.error('Create round error:', error); showFeedback('Failed to create round: ' + error.message, false); return; }
    if (data) await handleActivateRound(data.id);
    setNewRoundName('');
    showFeedback('Round created!', true);
  };

  // Mark a round as active in the DB — broadcasts to all Judge/TV screens via realtime
  const handleActivateRound = async (roundId: string) => {
    // Activate the new round FIRST — so TV sees a valid active round immediately
    await supabase.from('rounds').update({ active: true }).eq('id', roundId);
    // Then deactivate all others
    await supabase.from('rounds').update({ active: false }).neq('id', roundId);
    setActiveRoundId(roundId);
  };

  const handleCreatePlayer = async () => {
    if (!newPlayerName.trim()) return;
    const { error } = await supabase.from('players').insert({ name: newPlayerName });
    if (error) { console.error('Create player error:', error); showFeedback('Failed to add player: ' + error.message, false); return; }
    setNewPlayerName('');
    showFeedback(`Player added!`, true);
  };

  const handleAddPlayerToRound = async (playerId: string) => {
    if (!activeRoundId) return;
    const { error } = await supabase.from('round_players').insert({ round_id: activeRoundId, player_id: playerId });
    if (error) { console.error('Add to round error:', error); showFeedback('Failed to add player to round: ' + error.message, false); }
  };

  const handleSetCurrentPlayer = async (playerId: string) => {
    if (!activeRoundId) return;
    await supabase.from('rounds').update({ current_player_id: playerId }).eq('id', activeRoundId);
  };

  const handleFinalizeScore = async () => {
    if (!activeRoundId || !current_player_id || liveScores.length === 0) return;
    
    const total = liveScores.reduce((sum, s) => sum + s.score, 0);
    const avg = total / liveScores.length;

    // 1. Save the final score
    await supabase.from('scores').insert({
      round_id: activeRoundId,
      player_id: current_player_id,
      average_score: Number(avg.toFixed(2))
    });

    // 2. Clear current player FIRST — judges & TV immediately see "Waiting for next player"
    //    before the live_scores DELETE fires and could accidentally reopen the score form
    await supabase.from('rounds').update({ current_player_id: null }).eq('id', activeRoundId);

    // 3. Then clean up live scores
    await supabase.from('live_scores').delete()
      .eq('round_id', activeRoundId)
      .eq('player_id', current_player_id);
  };

  const handleResetLiveScores = async () => {
    if (!activeRoundId || !current_player_id) return;
    await supabase.from('live_scores').delete()
      .eq('round_id', activeRoundId)
      .eq('player_id', current_player_id);
  };

  // Wipe all tournament data — order matters due to foreign keys
  const handleClearDatabase = async () => {
    setClearing(true);
    await supabase.from('live_scores').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('scores').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('round_players').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('rounds').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('players').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    setClearing(false);
    setShowClearConfirm(false);
    setActiveRoundId(null);
    showFeedback('Database cleared. Ready for a new tournament!', true);
  };

  if (loading) return <div className="p-8 text-center text-zinc-400">Loading Admin Dashboard...</div>;

  // Feedback toast
  const FeedbackToast = feedback ? (
    <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-xl font-semibold shadow-2xl text-sm border transition-all ${
      feedback.ok 
        ? 'bg-green-500/20 border-green-500/40 text-green-400' 
        : 'bg-red-500/20 border-red-500/40 text-red-400'
    }`}>{feedback.msg}</div>
  ) : null;

  return (
    <>
    {FeedbackToast}

    {/* Confirmation Modal */}
    {showClearConfirm && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="bg-zinc-900 border border-red-500/40 rounded-2xl p-8 max-w-sm w-full mx-4 shadow-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
              <Trash2 className="w-5 h-5 text-red-400" />
            </div>
            <h2 className="text-lg font-bold text-white">Clear All Data?</h2>
          </div>
          <p className="text-zinc-400 text-sm mb-6">
            This will permanently delete <span className="text-red-400 font-semibold">all players, rounds, scores, and live scores</span>. This cannot be undone.
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => setShowClearConfirm(false)}
              className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-white py-3 rounded-xl font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleClearDatabase}
              disabled={clearing}
              className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-60 disabled:cursor-not-allowed text-white py-3 rounded-xl font-bold transition-colors flex items-center justify-center gap-2"
            >
              {clearing ? (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              {clearing ? 'Clearing...' : 'Yes, Clear All'}
            </button>
          </div>
        </div>
      </div>
    )}

    <div className="flex-1 flex flex-col p-4 md:p-6 lg:flex-row gap-6 max-w-7xl mx-auto w-full">
      {/* LEFT PANEL: Round & Players */}
      <div className="w-full lg:w-1/4 flex flex-col gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-xl">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2"><Settings className="w-5 h-5 text-zinc-400"/> Admin Setup</h2>
          
          <div className="mb-4">
            <label className="text-xs text-zinc-400 uppercase font-bold tracking-wider mb-2 block">Select Round</label>
            <select 
              value={activeRoundId || ''} 
              onChange={(e) => handleActivateRound(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none"
            >
              <option value="" disabled>Select a round...</option>
              {rounds.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>

          <div className="flex gap-2 mb-6">
            <input 
              type="text" value={newRoundName} onChange={e => setNewRoundName(e.target.value)}
              placeholder="New round name" className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm"
              onKeyDown={e => e.key === 'Enter' && handleCreateRound()}
            />
            <button onClick={handleCreateRound} className="bg-zinc-800 hover:bg-zinc-700 p-2 rounded text-zinc-300"><Plus className="w-5 h-5"/></button>
          </div>

          <div className="mb-4">
            <label className="text-xs text-zinc-400 uppercase font-bold tracking-wider mb-2 block flex justify-between">
              <span>All Players DB</span>
            </label>
            <div className="flex gap-2 mb-2">
              <input 
                type="text" value={newPlayerName} onChange={e => setNewPlayerName(e.target.value)}
                placeholder="New player name" className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm"
                onKeyDown={e => e.key === 'Enter' && handleCreatePlayer()}
              />
              <button onClick={handleCreatePlayer} className="bg-zinc-800 p-2 rounded text-zinc-300"><Plus className="w-5 h-5"/></button>
            </div>
          </div>

          {/* New Tournament / Clear DB button */}
          <button
            onClick={() => setShowClearConfirm(true)}
            className="w-full mt-2 flex items-center justify-center gap-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:text-red-300 py-2.5 rounded-lg text-sm font-semibold transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            New Tournament (Clear All Data)
          </button>
        </div>

        {activeRoundId && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-xl flex-1 flex flex-col">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2"><Users className="w-5 h-5 text-orange-400"/> Current Round Players</h2>
            <div className="flex-1 overflow-y-auto space-y-2 mb-4 pr-1">
              {playersInActiveRound.length === 0 ? (
                <p className="text-sm text-zinc-500 text-center py-4">No players in this round yet.</p>
              ) : (
                playersInActiveRound.map(p => {
                  const isCurrent = p.id === current_player_id;
                  return (
                    <div 
                      key={p.id} 
                      onClick={() => handleSetCurrentPlayer(p.id)}
                      className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between ${
                        isCurrent 
                        ? 'bg-orange-500/10 border-orange-500/50 text-orange-400' 
                        : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/50'
                      }`}
                    >
                      <span className="font-medium">{p.name}</span>
                      {isCurrent && <Play className="w-4 h-4 fill-orange-400" />}
                    </div>
                  )
                })
              )}
            </div>
            
            <div className="mt-auto">
              <label className="text-xs text-zinc-400 uppercase tracking-wider mb-2 block">Add from DB:</label>
              <select 
                onChange={(e) => {
                  if(e.target.value) {
                    handleAddPlayerToRound(e.target.value);
                    e.target.value = '';
                  }
                }}
                className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-sm"
                defaultValue=""
              >
                <option value="" disabled>+ Add Player...</option>
                {players.filter(p => !playersInActiveRound.find(ip => ip.id === p.id)).map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* CENTER PANEL: Live Control */}
      <div className="w-full lg:w-2/4 bg-zinc-900 border border-zinc-800 rounded-xl p-6 shadow-2xl flex flex-col relative overflow-hidden">
        {activeRoundId ? (
          <>
            <div className="text-center mb-8">
              <h2 className="text-sm tracking-widest text-zinc-500 uppercase font-bold mb-1">Live Action • {activeRound?.name}</h2>
              {current_player_id ? (
                <h1 className="text-4xl md:text-5xl font-black text-white mt-4">{players.find(p => p.id === current_player_id)?.name}</h1>
              ) : (
                <div className="h-32 flex items-center justify-center text-zinc-600 italic">Select a player to begin</div>
              )}
            </div>

            {current_player_id && (
              <div className="flex-1 flex flex-col justify-center">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                  {liveScores.map((score, i) => (
                    <div key={score.id} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 flex flex-col items-center justify-center animate-in zoom-in duration-300">
                      <span className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Judge {i+1}</span>
                      <span className="text-4xl font-black text-rose-400">{score.score}</span>
                    </div>
                  ))}
                  {liveScores.length === 0 && (
                    <div className="col-span-full py-8 text-center text-zinc-600 border border-dashed border-zinc-800 rounded-xl">
                      Waiting for judge scores...
                    </div>
                  )}
                </div>

                {liveScores.length > 0 && (
                  <div className="bg-zinc-950 rounded-2xl p-6 flex flex-col items-center border border-zinc-800 mb-8 border-t-4 border-t-orange-500">
                    <span className="text-sm text-zinc-400 uppercase tracking-widest font-bold mb-2">Live Average</span>
                    <span className="text-6xl font-black text-white">
                      {(liveScores.reduce((a,b) => a+b.score, 0) / liveScores.length).toFixed(1)}
                    </span>
                  </div>
                )}

                <div className="flex gap-4 mt-auto">
                  <button 
                    onClick={handleResetLiveScores}
                    className="flex-1 shrink-0 bg-zinc-800 hover:bg-zinc-700 text-white p-4 rounded-xl font-bold flex justify-center items-center gap-2 transition-colors"
                  >
                    <RefreshCw className="w-5 h-5"/> Reset Live
                  </button>
                  <button 
                    onClick={handleFinalizeScore}
                    disabled={liveScores.length === 0}
                    className="flex-[2] bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-400 hover:to-rose-400 text-white p-4 rounded-xl font-bold text-lg flex justify-center items-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(249,115,22,0.3)] disabled:shadow-none"
                  >
                    <CheckCircle className="w-6 h-6"/> Finalize Score
                  </button>
                </div>
              </div>
            )}
            
            {/* 5 Judge Links */}
            <div className="absolute top-2 right-2">
              <div className="flex flex-col gap-1">
                {[1,2,3,4,5].map(n => (
                  <div key={n} className="flex gap-1 items-center">
                    <span className="text-xs text-zinc-500 w-14 text-right">Judge {n}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/judge?n=${n}`);
                      }}
                      title={`${window.location.origin}/judge?n=${n}`}
                      className="text-xs bg-zinc-800 text-zinc-400 px-2 py-1 rounded hover:bg-zinc-700 hover:text-white transition"
                    >📋</button>
                    <a href={`/judge?n=${n}`} target="_blank"
                      className="text-xs bg-zinc-800 text-zinc-400 px-2 py-1 rounded hover:bg-zinc-700 hover:text-white transition">↗</a>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="h-full flex items-center justify-center text-zinc-600 text-lg">Create or select a round to start</div>
        )}
      </div>

      {/* RIGHT PANEL: Leaderboard */}
      <div className="w-full lg:w-1/4 bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-xl flex flex-col">
        <h2 className="text-lg font-bold mb-6 flex items-center justify-between">
          <span className="flex items-center gap-2"><Target className="w-5 h-5 text-rose-400"/> Leaderboard</span>
          {activeRoundId && <a href="/leaderboard" target="_blank" className="text-xs text-orange-400 hover:text-orange-300">TV View↗</a>}
        </h2>
        
        <div className="flex-1 overflow-y-auto pr-1">
          {finalScores.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-4">No final scores yet.</p>
          ) : (
            <div className="space-y-3">
              {[...finalScores].sort((a,b) => b.average_score - a.average_score).map((fs, i) => {
                const p = players.find(p => p.id === fs.player_id);
                const isTop3 = i < 3;
                return (
                  <div key={fs.id} className={`flex items-center justify-between p-3 rounded-lg border ${isTop3 ? 'bg-orange-500/5 border-orange-500/20' : 'bg-zinc-950 border-zinc-800'}`}>
                    <div className="flex items-center gap-3">
                      <span className={`text-lg font-black ${i===0 ? 'text-yellow-400' : i===1 ? 'text-zinc-300' : i===2 ? 'text-amber-600' : 'text-zinc-600'}`}>#{i+1}</span>
                      <span className="font-semibold text-zinc-200">{p?.name || 'Unknown'}</span>
                    </div>
                    <span className="text-xl font-bold bg-zinc-800 px-3 py-1 rounded text-white">{fs.average_score}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
