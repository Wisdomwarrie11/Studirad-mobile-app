import React from 'react';
import { Building2, Eye, GraduationCap, User, X } from 'lucide-react';
import { ProfileViewRecord } from '../../types';
import { formatDateTime12h } from '../../utils/timeFormat';

interface ProfileViewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  views: ProfileViewRecord[];
}

export const ProfileViewsModal: React.FC<ProfileViewsModalProps> = ({
  isOpen,
  onClose,
  views,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-60 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 text-left"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#121824] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Eye className="w-5 h-5 text-[#f59e0b]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {views.length} {views.length === 1 ? 'person' : 'people'} viewed your profile
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Real-time profile viewer activity
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {views.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Eye className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No profile views recorded yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                When employers or members open your Available for Work card, their name, qualification, and organization will appear here.
              </p>
            </div>
          ) : (
            views.map((view) => (
              <div
                key={view.id}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-full bg-[#002147] text-white flex items-center justify-center font-bold text-sm shrink-0">
                  {view.viewerName?.charAt(0)?.toUpperCase() || <User className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {view.viewerName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                    <span className="truncate">{view.viewerQualification}</span>
                  </p>
                  {view.viewerOrganization && (
                    <p className="text-xs font-semibold text-[#002147] dark:text-[#38BDF8] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{view.viewerOrganization}</span>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    {formatDateTime12h(view.viewedAt) || 'Recently'}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
