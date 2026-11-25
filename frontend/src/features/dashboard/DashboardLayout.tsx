import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Send,
  ChevronDown,
  Search,
  SlidersHorizontal,
  RotateCcw,
  ExternalLink,
  MessageSquare,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { API_BASE_URL, apiFetch } from '../../lib/api';
import { SlackStatus, User } from '../../types';

interface DashboardLayoutProps {
  user: User;
  activeTab: 'scheduled' | 'sent';
  onTabChange: (tab: 'scheduled' | 'sent') => void;
  onComposeClick: () => void;
  scheduledCount?: number;
  sentCount?: number;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onRefresh: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  user,
  activeTab,
  onTabChange,
  onComposeClick,
  scheduledCount = 0,
  sentCount = 0,
  searchQuery,
  onSearchChange,
  onRefresh,
  onLogout,
  children,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [slackStatus, setSlackStatus] = useState<SlackStatus | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDropdownOpen(false);
      }
      if (filterRef.current && !filterRef.current.contains(target)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRefreshClick = () => {
    setIsRefreshing(true);
    onRefresh();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  // Fetch Slack integration status
  const fetchSlackStatus = async () => {
    try {
      const status = await apiFetch<SlackStatus>('/api/slack/status');
      setSlackStatus(status);
    } catch {
      setSlackStatus({ connected: false });
    }
  };

  useEffect(() => {
    fetchSlackStatus();
  }, []);

  const handleSlackConnect = () => {
    window.location.href = `${API_BASE_URL}/api/slack/connect`;
  };

  const handleSlackDisconnect = async () => {
    try {
      await apiFetch('/api/slack/disconnect', { method: 'DELETE' });
      setSlackStatus({ connected: false });
    } catch (err) {
      console.error('Failed to disconnect Slack', err);
    }
  };

  return (
    <div className="flex h-screen bg-white overflow-hidden text-gray-900">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/40 z-40 md:hidden backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Left Sidebar (~250px) - Responsive Drawer on Mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[250px] flex-shrink-0 border-r border-[#E5E7EB] flex flex-col justify-between p-4 bg-white transition-transform duration-300 md:static md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Logo matching Figma Stencil/Pixel ONB wordmark */}
          <div className="flex items-center justify-between px-2 py-1">
            <span className="font-extrabold text-2xl tracking-tighter text-black select-none">
              ONB
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1 text-gray-400 hover:text-gray-700 md:hidden rounded-lg"
              title="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User Profile Card with Dropdown */}
          <div className="relative mt-3" ref={dropdownRef}>
            <div
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center justify-between p-2 rounded-xl bg-[#F5F6F8] hover:bg-gray-100 cursor-pointer transition-colors select-none"
            >
              <div className="flex items-center gap-2.5 overflow-hidden">
                {user.avatarUrl && !avatarError ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-brand-green/20 text-brand-green font-semibold text-xs flex items-center justify-center flex-shrink-0">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="overflow-hidden">
                  <p className="text-xs font-semibold text-gray-900 truncate leading-snug">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-gray-400 truncate leading-snug">
                    {user.email}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-gray-500 transition-transform flex-shrink-0 ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </div>

            {/* Dropdown Popover */}
            {dropdownOpen && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-2 z-50 text-xs space-y-1">
                {/* Slack Connect Button */}
                {slackStatus?.connected ? (
                  <div className="flex items-center justify-between p-2 rounded-lg bg-[#F5F6F8]">
                    <div className="flex items-center gap-1.5 truncate text-green-700 font-medium">
                      <MessageSquare className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">#{slackStatus.channelName || 'Slack'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSlackDisconnect}
                      className="text-red-500 hover:text-red-700 font-medium text-[11px] ml-2"
                    >
                      Disconnect
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleSlackConnect}
                    className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[#F5F6F8] text-gray-700 font-medium text-left"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-purple-600" />
                    <span>Connect Slack</span>
                  </button>
                )}

                {/* Queue Monitor (Bull Board) */}
                <a
                  href={`${API_BASE_URL}/admin/queues`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[#F5F6F8] text-gray-700 font-medium text-left"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                  <span>Queue Monitor</span>
                </a>

                {/* Logout Button */}
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-red-50 text-red-600 font-medium text-left"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>

          {/* Full-Width Outlined Compose Button */}
          <button
            type="button"
            onClick={() => {
              onComposeClick();
              setMobileMenuOpen(false);
            }}
            className="w-full mt-3 h-10 border border-brand-green text-brand-green font-medium text-sm rounded-full flex items-center justify-center hover:bg-brand-softMint transition-colors"
          >
            Compose
          </button>

          {/* CORE Section */}
          <div className="mt-6">
            <p className="text-[11px] font-semibold text-gray-400 tracking-wider uppercase px-2 mb-1.5">
              CORE
            </p>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onTabChange('scheduled');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'scheduled'
                    ? 'bg-[#E8F5EE] text-gray-900 font-semibold'
                    : 'text-gray-600 hover:bg-[#F5F6F8]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-gray-700" />
                  <span>Scheduled</span>
                </div>
                <span className="text-[11px] text-gray-500 font-medium">
                  {scheduledCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onTabChange('sent');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'sent'
                    ? 'bg-[#E8F5EE] text-gray-900 font-semibold'
                    : 'text-gray-600 hover:bg-[#F5F6F8]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Send className="w-4 h-4 text-gray-700" />
                  <span>Sent</span>
                </div>
                <span className="text-[11px] text-gray-500 font-medium">
                  {sentCount}
                </span>
              </button>
            </nav>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-white">
        {/* Top Search & Actions Bar matching Figma Frame 1/2 */}
        <header className="h-16 border-b border-[#E5E7EB] px-3 md:px-6 flex items-center justify-between gap-3 flex-shrink-0">
          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-1 text-gray-600 hover:text-gray-900 hover:bg-[#F5F6F8] rounded-xl md:hidden flex-shrink-0"
            title="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative flex-1 max-w-xl">
            <div className="flex items-center bg-[#F5F6F8] rounded-full pl-3.5 pr-2 py-1.5">
              <Search className="w-4 h-4 text-gray-400 flex-shrink-0 mr-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search"
                className="w-full bg-transparent text-xs text-gray-800 placeholder-gray-400 focus:outline-none"
              />

              <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                {/* Filter Dropdown matching Figma sliders icon */}
                <div className="relative" ref={filterRef}>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(!filterOpen)}
                    className={`p-1.5 rounded-full transition-colors ${
                      filterOpen
                        ? 'bg-brand-softMint text-brand-green'
                        : 'text-gray-500 hover:text-gray-800 hover:bg-gray-200/60'
                    }`}
                    title="Filter view"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>

                  {filterOpen && (
                    <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-2 z-50 text-xs space-y-1">
                      <div className="px-2 py-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                        Quick Filter
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onTabChange('scheduled');
                          setFilterOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-lg transition-colors flex items-center justify-between ${
                          activeTab === 'scheduled'
                            ? 'bg-[#E8F5EE] text-brand-green font-semibold'
                            : 'text-gray-700 hover:bg-[#F5F6F8]'
                        }`}
                      >
                        <span>Scheduled</span>
                        <span className="text-[11px] text-gray-400">{scheduledCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onTabChange('sent');
                          setFilterOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-lg transition-colors flex items-center justify-between ${
                          activeTab === 'sent'
                            ? 'bg-[#E8F5EE] text-brand-green font-semibold'
                            : 'text-gray-700 hover:bg-[#F5F6F8]'
                        }`}
                      >
                        <span>Sent</span>
                        <span className="text-[11px] text-gray-400">{sentCount}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Refresh Button with animation feedback matching Figma circular arrow */}
                <button
                  type="button"
                  onClick={handleRefreshClick}
                  className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-200/60 rounded-full transition-colors"
                  title="Refresh emails"
                >
                  <RotateCcw
                    className={`w-3.5 h-3.5 transition-transform duration-500 ${
                      isRefreshing ? 'rotate-180 text-brand-green' : ''
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic View Container */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
