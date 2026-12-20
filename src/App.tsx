import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppUpdateWatcher } from './components/AppUpdateWatcher';
import { IosMetaBreakoutBanner } from './components/IosMetaBreakoutBanner';
import { FunnelHomePage } from './pages/FunnelHomePage';
import { ProjectKickoffRoom } from './pages/ProjectKickoffRoom';
import { Stage1PrototypePage } from './pages/Stage1PrototypePage';
import { AdminDashboard } from './pages/AdminDashboard';

export function App() {
  return (
    <BrowserRouter>
      <AppUpdateWatcher />
      <IosMetaBreakoutBanner />
      <Routes>
        <Route path="/" element={<FunnelHomePage />} />
        <Route path="/project/:slug" element={<ProjectKickoffRoom />} />
        <Route path="/stage1/:slug" element={<Stage1PrototypePage />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
