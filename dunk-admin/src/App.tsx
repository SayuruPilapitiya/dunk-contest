import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import AdminDashboard from './pages/AdminDashboard';
import JudgeInterface from './pages/JudgeInterface';
import TVLeaderboard from './pages/TVLeaderboard';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-zinc-950 text-slate-100 flex flex-col font-sans">
        <header className="bg-zinc-900 border-b border-zinc-800 p-4">
          <div className="container mx-auto flex items-center justify-between">
            <h1 className="text-xl font-bold bg-gradient-to-r from-orange-400 to-rose-400 bg-clip-text text-transparent">
              Dunk Contest Live
            </h1>
            <nav className="flex gap-4 text-sm">
              <Link to="/" className="text-zinc-400 hover:text-white transition-colors">Admin</Link>
              <Link to="/judge" className="text-zinc-400 hover:text-white transition-colors">Judge</Link>
              <Link to="/leaderboard" className="text-zinc-400 hover:text-white transition-colors">TV</Link>
            </nav>
          </div>
        </header>

        <main className="flex-1 flex flex-col">
          <Routes>
            <Route path="/" element={<AdminDashboard />} />
            {/* Generic routes — auto-follow the active round */}
            <Route path="/judge" element={<JudgeInterface />} />
            <Route path="/leaderboard" element={<TVLeaderboard />} />
            {/* Legacy routes with explicit roundId still work */}
            <Route path="/judge/:roundId" element={<JudgeInterface />} />
            <Route path="/leaderboard/:roundId" element={<TVLeaderboard />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
