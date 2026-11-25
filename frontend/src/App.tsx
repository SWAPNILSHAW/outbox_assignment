import React, { useState } from 'react';
import { useAuth } from './features/auth/AuthContext';
import { LoginView } from './features/auth/LoginView';
import { ComposeView } from './features/compose/ComposeView';
import { DashboardLayout } from './features/dashboard/DashboardLayout';
import { EmailDetailView } from './features/emails/EmailDetailView';
import { EmailListView } from './features/emails/EmailListView';
import { EmailJob } from './types';

export const App: React.FC = () => {
  const { user, loading, logout } = useAuth();
  const [currentView, setCurrentView] = useState<'dashboard' | 'compose' | 'detail'>('dashboard');
  const [selectedEmail, setSelectedEmail] = useState<EmailJob | null>(null);
  const [activeTab, setActiveTab] = useState<'scheduled' | 'sent'>('scheduled');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [counts, setCounts] = useState({ scheduled: 0, sent: 0 });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const triggerRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-green border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  return (
    <>
      {toastMessage && (
        <div className="fixed bottom-6 right-6 bg-gray-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-medium z-50 flex items-center gap-2 animate-fade-in">
          <span>{toastMessage}</span>
        </div>
      )}

      {currentView === 'compose' ? (
        <ComposeView
          onBack={() => {
            setCurrentView('dashboard');
            triggerRefresh();
          }}
          onSuccess={() => {
            setCurrentView('dashboard');
            setActiveTab('scheduled');
            triggerRefresh();
            showToast('Emails scheduled successfully!');
          }}
        />
      ) : currentView === 'detail' && selectedEmail ? (
        <EmailDetailView
          email={selectedEmail}
          user={user}
          onBack={() => {
            setSelectedEmail(null);
            setCurrentView('dashboard');
            triggerRefresh();
          }}
        />
      ) : (
        <DashboardLayout
          user={user}
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            setSelectedEmail(null);
          }}
          onComposeClick={() => setCurrentView('compose')}
          scheduledCount={counts.scheduled}
          sentCount={counts.sent}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onRefresh={triggerRefresh}
          onLogout={logout}
        >
          <EmailListView
            type={activeTab}
            searchQuery={searchQuery}
            refreshTrigger={refreshTrigger}
            onSelectEmail={(email) => {
              setSelectedEmail(email);
              setCurrentView('detail');
            }}
            onCountsUpdated={setCounts}
          />
        </DashboardLayout>
      )}
    </>
  );
};
