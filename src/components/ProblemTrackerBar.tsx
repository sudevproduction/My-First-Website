import React from 'react';
import { usePortal } from '../context/PortalContext';
import { MaintenanceTicket, ProblemCategory } from '../types';

export const PROBLEM_CATEGORIES: (ProblemCategory | 'Maintenance')[] = [
  'OHTs',
  'OHMBR',
  'IPS',
  'Pumps',
  'Motors',
  'Staff',
  'Maintenance',
];

export function getProblemCategoryLabel(cat: ProblemCategory | 'Maintenance'): string {
  return cat === 'Maintenance' ? 'Maintenance Tracker' : cat;
}

export function classifyTicketCategory(ticket: MaintenanceTicket): ProblemCategory {
  if (ticket.categoryTag) return ticket.categoryTag;
  const hay = `${ticket.equipment} ${ticket.description}`.toLowerCase();
  if (/\bscada\b|plc|telemetry|rtu/.test(hay)) {
    return 'SCADA';
  }
  if (/\bvehicle\b|tractor|\bjcb\b|\bjeep\b|\bbike\b|fuel|odometer/.test(hay)) {
    return 'Vehicles';
  }
  if (ticket.equipmentType === 'Pump' || /\bpump\b|pump-\d|centrifugal|submersible/.test(hay)) {
    return 'Pumps';
  }
  if (/\bmotor\b|motor-\d|winding|hp/.test(hay)) {
    return 'Motors';
  }
  if (/\bohmbr\b|dosing/.test(hay)) {
    return 'OHMBR';
  }
  if (/\boht\b|\bbfm\b|valve|flow meter/.test(hay)) {
    return 'OHTs';
  }
  if (/staff|operator|helper|fitter|electrician|technician|supervisor|attendance|shift/.test(hay)) {
    return 'Staff';
  }
  if (ticket.equipmentType === 'Electricity Panel' || /\bips\b|panel|starter|vfd|feeder|sump|intake/.test(hay)) {
    return 'IPS';
  }
  return 'IPS';
}

export function isTicketOpen(ticket: MaintenanceTicket): boolean {
  return ticket.status !== 'Resolved' && ticket.status !== 'Closed';
}

export function getSiteCategoryOpenCount(
  tickets: MaintenanceTicket[],
  siteId: string,
  category: ProblemCategory | 'Maintenance'
): number {
  const openSiteTickets = tickets.filter((t) => t.siteId === siteId && isTicketOpen(t));
  if (category === 'Maintenance') return openSiteTickets.length;
  return openSiteTickets.filter((t) => classifyTicketCategory(t) === category).length;
}

interface ProblemTrackerBarProps {
  siteId: string;
  compact?: boolean;
  onAfterNavigate?: () => void;
}

export const ProblemTrackerBar: React.FC<ProblemTrackerBarProps> = ({
  siteId,
  compact = false,
  onAfterNavigate,
}) => {
  const { state, navigate } = usePortal();

  return (
    <div className={compact ? 'mt-2.5 pt-2.5 border-t border-slate-100' : 'flex flex-wrap gap-2'}>
      {compact && (
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
          Site Problem &amp; Maintenance Trackers
        </div>
      )}
      <div className={compact ? 'flex flex-wrap gap-1.5' : 'flex flex-wrap gap-2'}>
        {PROBLEM_CATEGORIES.map((cat) => {
          const openCount = getSiteCategoryOpenCount(state.tickets, siteId, cat);
          const hasProblem = openCount > 0;
          const label = getProblemCategoryLabel(cat);
          return (
            <button
              key={cat}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate('problem-tracker', { siteId, problemCategory: cat });
                onAfterNavigate?.();
              }}
              className={`inline-flex items-center gap-1.5 rounded border font-semibold transition-colors ${
                compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
              } ${
                hasProblem
                  ? 'bg-red-50 border-red-300 text-red-800 hover:bg-red-100'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              }`}
              title={
                hasProblem
                  ? `${openCount} open problem${openCount > 1 ? 's' : ''} in ${label}`
                  : `0 open problems in ${label}`
              }
            >
              <span
                className={`w-2 h-2 rounded-full ${hasProblem ? 'bg-red-600' : 'bg-emerald-600'}`}
              />
              <span>
                {label}
                {hasProblem ? ` – ${openCount}` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
