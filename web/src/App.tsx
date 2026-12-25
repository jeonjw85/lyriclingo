import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppFooter } from './components/AppFooter';
import { I18nProvider } from './i18n';
import { SearchPage } from './pages/SearchPage';
import { StudyPage } from './pages/StudyPage';
import { VocabPage } from './pages/VocabPage';

export default function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/songs/:id" element={<StudyPage />} />
          <Route path="/vocab" element={<VocabPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <AppFooter />
      </BrowserRouter>
    </I18nProvider>
  );
}
