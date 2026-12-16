import type {
  AssetRecord,
  AttendanceRecord,
  BiometricDevice,
  ElectricityDailyLog,
  EmployeeCategory,
  LeaveRequest,
  MaintenanceTicket,
  OhtAssignmentAuditEntry,
  OhtRecord,
  PortalNotification,
  PortalUser,
  PumpApprovalAuditEntry,
  PumpDailyOperation,
  PumpRecord,
  RaBill,
  SiteCorrespondenceItem,
  SiteEmployee,
  SiteInfo,
  SitePayrollSummary,
  SystemAuditEntry,
} from '../types';

export const TODAY_ISO = new Date().toISOString().slice(0, 10);

function makeMeterSvgPreview(title: string, value: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" rx="8" fill="${bg}"/><rect x="16" y="16" width="288" height="168" rx="6" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/><text x="28" y="46" fill="#94a3b8" font-family="monospace" font-size="12" font-weight="bold">${title}</text><rect x="28" y="64" width="264" height="62" rx="4" fill="#1e293b" stroke="#475569"/><text x="160" y="106" text-anchor="middle" fill="#34d399" font-family="monospace" font-size="28" font-weight="bold">${value}</text><text x="28" y="156" fill="#cbd5e1" font-family="sans-serif" font-size="11">CMR Infrastructure Pvt. Ltd. · LIVE CAMERA STAMP · ${TODAY_ISO}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeInitials(name: string): string {
  const cleaned = name.replace(/^(Mr\.|Mrs\.|Ms\.)\s+/i, '').trim();
  const parts = cleaned.split(/[\s&]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

export const INITIAL_SITES: SiteInfo[] = [
  {
    id: 'SITE-01',
    name: 'Damehdi',
    group: 'Independent',
    cap: '10.5 MLD',
    capMld: 10.5,
    incharge: 'Amit Kumar',
    staff: 42,
    presentToday: 40,
    ohtCount: 30,
    ohtSubmitted: 29,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '1,420 kWh',
    kwhNum: 1420,
    status: 'Running',
    statusType: 'success',
  },
  {
    id: 'SITE-02',
    name: 'Kirgi',
    group: 'Independent',
    cap: '5.45 MLD',
    capMld: 5.45,
    incharge: 'Praveen Ku. Pandey',
    staff: 38,
    presentToday: 36,
    ohtCount: 30,
    ohtSubmitted: 30,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '980 kWh',
    kwhNum: 980,
    status: 'Running',
    statusType: 'success',
  },
  {
    id: 'SITE-03',
    name: 'Barakothar (Rewa)',
    group: 'Rewa',
    cap: '13 MLD',
    capMld: 13.0,
    incharge: 'Ashok Kushwaha',
    staff: 44,
    presentToday: 41,
    ohtCount: 30,
    ohtSubmitted: 29,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '1,690 kWh',
    kwhNum: 1690,
    status: 'Running',
    statusType: 'success',
  },
  {
    id: 'SITE-04',
    name: 'Ranitalab (Rewa)',
    group: 'Rewa',
    cap: '13.5 MLD',
    capMld: 13.5,
    incharge: 'Amit Parihar',
    staff: 44,
    presentToday: 40,
    ohtCount: 30,
    ohtSubmitted: 25,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '1,740 kWh',
    kwhNum: 1740,
    status: 'Pending',
    statusType: 'warning',
  },
  {
    id: 'SITE-05',
    name: 'Kuthuliya (Rewa)',
    group: 'Rewa',
    cap: '17.5 + 14 + 37 MLD',
    capMld: 68.5,
    incharge: 'Sanjeev & KK Tripathi',
    staff: 54,
    presentToday: 51,
    ohtCount: 30,
    ohtSubmitted: 28,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '3,840 kWh',
    kwhNum: 3840,
    status: 'Running',
    statusType: 'success',
    subUnits: [
      { name: 'WTP Unit 1', capacity: '17.5 MLD', treatedToday: '16.9 MLD Treated Today', status: 'Running' },
      { name: 'WTP Unit 2', capacity: '14.0 MLD', treatedToday: '13.4 MLD Treated Today', status: 'Running' },
      { name: 'WTP Unit 3', capacity: '37.0 MLD', treatedToday: '35.8 MLD Treated Today', status: 'Running' },
    ],
  },
  {
    id: 'SITE-06',
    name: 'Barhi',
    group: 'Independent',
    cap: '2.58 MLD',
    capMld: 2.58,
    incharge: 'Ankit Shukla',
    staff: 36,
    presentToday: 34,
    ohtCount: 30,
    ohtSubmitted: 30,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '620 kWh',
    kwhNum: 620,
    status: 'Running',
    statusType: 'success',
  },
  {
    id: 'SITE-07',
    name: 'Khurai',
    group: 'Independent',
    cap: '12.8 MLD',
    capMld: 12.8,
    incharge: 'Saurabh Baderia',
    staff: 42,
    presentToday: 37,
    ohtCount: 30,
    ohtSubmitted: 28,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '1,610 kWh',
    kwhNum: 1610,
    status: 'Breakdown',
    statusType: 'critical',
  },
  {
    id: 'SITE-08',
    name: 'Dhanora',
    group: 'Independent',
    cap: '3.76 MLD',
    capMld: 3.76,
    incharge: 'Sachin',
    staff: 36,
    presentToday: 33,
    ohtCount: 30,
    ohtSubmitted: 29,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '790 kWh',
    kwhNum: 790,
    status: 'Running',
    statusType: 'success',
  },
  {
    id: 'SITE-09',
    name: 'Khandwa',
    group: 'Independent',
    cap: '13.6 MLD',
    capMld: 13.6,
    incharge: 'Saurabh Rathore',
    staff: 42,
    presentToday: 39,
    ohtCount: 30,
    ohtSubmitted: 28,
    ohmbrCount: 2,
    ipsCount: 2,
    pumpsCount: 8,
    motorsCount: 8,
    kwh: '1,710 kWh',
    kwhNum: 1710,
    status: 'Pending',
    statusType: 'warning',
  },
];

export const INITIAL_USERS: PortalUser[] = [
  // Managing Director (MD)
  {
    id: 'MDJSKRAO',
    username: 'MDJSKRAO',
    name: 'J. Satish K Rao',
    initials: 'JR',
    role: 'MD',
    roleLabel: 'MD',
    designation: 'MD',
    scopeLabel: 'All 9 Sites · All Modules',
    status: 'Active',
    lastLogin: '09 Dec 2026, 08:15 AM',
  },
  // Chief Executive Officer (CEO)
  {
    id: 'CEOSKT',
    username: 'CEOSKT',
    name: 'Sushil Kumar Tiwari',
    initials: 'ST',
    role: 'CEO',
    roleLabel: 'CEO',
    designation: 'CEO',
    scopeLabel: 'All 9 Sites · All Modules',
    status: 'Active',
    lastLogin: '09 Dec 2026, 08:40 AM',
  },
  // Head Office Team (6)
  {
    id: 'HO-01',
    username: 'HO-01',
    name: 'Shrikant Dubey',
    initials: 'SD',
    role: 'HO',
    roleLabel: 'HO Team',
    designation: 'HO Team Lead',
    scopeLabel: 'All 9 Sites · Management & Billing',
    status: 'Active',
    lastLogin: '09 Dec 2026, 09:05 AM',
  },
  {
    id: 'HO-02',
    username: 'HO-02',
    name: 'Girish Kumar',
    initials: 'GK',
    role: 'HO',
    roleLabel: 'HO Team',
    designation: 'HO Billing & Compliance',
    scopeLabel: 'All 9 Sites · Management & Billing',
    status: 'Active',
    lastLogin: '09 Dec 2026, 09:12 AM',
  },
  {
    id: 'HO-03',
    username: 'HO-03',
    name: 'Sudhanshu Shekhar Shukla',
    initials: 'SS',
    role: 'HO',
    roleLabel: 'HO Team',
    designation: 'HO Operations Analyst',
    scopeLabel: 'All 9 Sites · Management & Billing',
    status: 'Active',
    lastLogin: '09 Dec 2026, 09:18 AM',
  },
  {
    id: 'HO-04',
    username: 'HO-04',
    name: 'Kamlesh Kumar',
    initials: 'KK',
    role: 'HO',
    roleLabel: 'HO Team',
    designation: 'HO HR & Payroll',
    scopeLabel: 'All 9 Sites · Management & Billing',
    status: 'Active',
    lastLogin: '09 Dec 2026, 09:25 AM',
  },
  {
    id: 'HO-05',
    username: 'HO-05',
    name: 'Rajkumar Singh',
    initials: 'RS',
    role: 'HO',
    roleLabel: 'HO Team',
    designation: 'HO Asset Coordinator',
    scopeLabel: 'All 9 Sites · Management & Billing',
    status: 'Active',
    lastLogin: '09 Dec 2026, 09:30 AM',
  },
  {
    id: 'HO-06',
    username: 'HO-06',
    name: 'Praveen Kumar Khare',
    initials: 'PK',
    role: 'HO',
    roleLabel: 'HO Team',
    designation: 'HO Audit & MIS',
    scopeLabel: 'All 9 Sites · Management & Billing',
    status: 'Active',
    lastLogin: '09 Dec 2026, 09:35 AM',
  },
  // Plant Incharges (9 sites)
  ...INITIAL_SITES.map((site, idx) => ({
    id: `PI-0${idx + 1}`,
    username: `PI-0${idx + 1}`,
    name: site.incharge,
    initials: makeInitials(site.incharge),
    role: 'PI' as const,
    roleLabel: 'Plant Incharge',
    designation: 'Plant Incharge',
    scopeLabel: `${site.name} Only`,
    siteId: site.id,
    status: 'Active' as const,
    lastLogin: '09 Dec 2026, 07:55 AM',
  })),
  // Placeholder Operator Portal Accounts
  {
    id: 'PO-01',
    username: 'PO-01',
    name: 'Pump Operator - 01',
    initials: 'PO',
    role: 'PO',
    roleLabel: 'Pump Operator',
    designation: 'Pump Operator',
    scopeLabel: 'Kuthuliya (Rewa) · IPS-01 Pumps',
    siteId: 'SITE-05',
    status: 'Active',
    lastLogin: '09 Dec 2026, 06:00 AM',
  },
  {
    id: 'PO-02',
    username: 'PO-02',
    name: 'Pump Operator - 02',
    initials: 'PO',
    role: 'PO',
    roleLabel: 'Pump Operator',
    designation: 'Pump Operator',
    scopeLabel: 'Kuthuliya (Rewa) · IPS-02 Pumps',
    siteId: 'SITE-05',
    status: 'Active',
    lastLogin: '09 Dec 2026, 06:10 AM',
  },
  {
    id: 'VO-01',
    username: 'VO-01',
    name: 'Valve Operator - 01',
    initials: 'VO',
    role: 'VO',
    roleLabel: 'Valve Operator',
    designation: 'Valve Operator',
    scopeLabel: 'Kuthuliya (Rewa) · OHT-01',
    siteId: 'SITE-05',
    status: 'Active',
    lastLogin: '09 Dec 2026, 06:18 AM',
  },
  {
    id: 'VO-02',
    username: 'VO-02',
    name: 'Valve Operator - 02',
    initials: 'VO',
    role: 'VO',
    roleLabel: 'Valve Operator',
    designation: 'Valve Operator',
    scopeLabel: 'Kuthuliya (Rewa) · OHT-02',
    siteId: 'SITE-05',
    status: 'Active',
    lastLogin: '09 Dec 2026, 06:22 AM',
  },
  {
    id: 'VO-03',
    username: 'VO-03',
    name: 'Valve Operator - 03',
    initials: 'VO',
    role: 'VO',
    roleLabel: 'Valve Operator',
    designation: 'Valve Operator',
    scopeLabel: 'Kuthuliya (Rewa) · OHT-03',
    siteId: 'SITE-05',
    status: 'Active',
    lastLogin: '08 Dec 2026, 06:15 PM',
  },
];

const SITE_CODE_MAP: Record<string, string> = {
  'SITE-01': 'DHA',
  'SITE-02': 'KIR',
  'SITE-03': 'BAR',
  'SITE-04': 'RAN',
  'SITE-05': 'KUT',
  'SITE-06': 'BHI',
  'SITE-07': 'KHU',
  'SITE-08': 'DHN',
  'SITE-09': 'KHA',
};

export function buildDefaultAssetsForSite(site: SiteInfo): AssetRecord[] {
  const code = SITE_CODE_MAP[site.id] || site.id.replace('SITE-', 'S');
  const list: AssetRecord[] = [];
  const createdAt = '2026-04-01';

  // 2 IPS per site
  for (let i = 1; i <= 2; i++) {
    const num = String(i).padStart(2, '0');
    list.push({
      id: `AST-${code}-IPS-${num}`,
      name: `IPS-${num}`,
      siteId: site.id,
      category: 'IPS',
      location: i === 1 ? 'Primary Intake Sump' : 'Booster Pumping Station',
      status: site.id === 'SITE-07' && i === 1 ? 'Breakdown' : 'Active',
      assignedOperatorCode: `PO-${num}`,
      assignedOperatorName: `Pump Operator - ${num}`,
      meterId: `EM-${code}-${num}`,
      createdAt,
      archived: false,
    });
  }

  // 2 OHMBR per site
  for (let i = 1; i <= 2; i++) {
    const num = String(i).padStart(2, '0');
    list.push({
      id: `AST-${code}-OHMBR-${num}`,
      name: `OHMBR-${num}`,
      siteId: site.id,
      category: 'OHMBR',
      location: i === 1 ? 'WTP Clear Water Campus' : 'Distribution Balancing Node',
      status: 'Active',
      createdAt,
      archived: false,
    });
  }

  // 30 OHT per site (OHT-01 .. OHT-30), 1-to-1 VO assignment for available site VOs
  const zones = ['Zone A', 'Zone B', 'Sector B', 'Sector C', 'Sector D', 'Sector E'];
  const assignedVoLimit = site.id === 'SITE-05' ? 20 : 15;
  for (let i = 1; i <= 30; i++) {
    const num = String(i).padStart(2, '0');
    const hasOperator = i <= assignedVoLimit;
    list.push({
      id: `AST-${code}-OHT-${num}`,
      name: `OHT-${num}`,
      siteId: site.id,
      category: 'OHT',
      location: zones[(i - 1) % zones.length],
      status: 'Active',
      assignedOperatorCode: hasOperator ? `VO-${num}` : undefined,
      assignedOperatorName: hasOperator ? `Valve Operator - ${num}` : undefined,
      meterId: `BFM-${code}-${num}`,
      createdAt,
      archived: false,
    });
  }

  return list;
}

export const INITIAL_ASSETS: AssetRecord[] = INITIAL_SITES.flatMap((s) => buildDefaultAssetsForSite(s));

export function buildDefaultEmployeesForSite(site: SiteInfo, siteIdx: number): SiteEmployee[] {
  const createdAt = '2026-04-01';
  const rows: SiteEmployee[] = [];
  const piCode = `PI-${String(siteIdx + 1).padStart(2, '0')}`;

  rows.push({
    id: piCode,
    username: piCode,
    siteId: site.id,
    name: site.incharge,
    category: 'Plant Incharge',
    status: 'Active',
    createdAt,
  });

  const addBatch = (prefix: string, label: string, category: EmployeeCategory, count: number) => {
    for (let i = 1; i <= count; i++) {
      const num = String(i).padStart(2, '0');
      const id = `${prefix}-${num}`;
      rows.push({
        id,
        username: id,
        siteId: site.id,
        name: `${label} - ${num}`,
        category,
        status: 'Active',
        assignedAssetId:
          category === 'Pump Operator'
            ? `IPS-0${((i - 1) % 2) + 1}`
            : category === 'Valve Operator' && i <= 30
            ? `OHT-${num}`
            : undefined,
        createdAt,
      });
    }
  };

  addBatch('SUP', 'Supervisor', 'Supervisor', 2);
  addBatch('PO', 'Pump Operator', 'Pump Operator', 6);
  const voCount = site.id === 'SITE-05' ? 20 : 15;
  addBatch('VO', 'Valve Operator', 'Valve Operator', voCount);
  addBatch('ELEC', 'Electrician', 'Electrician', 2);
  addBatch('FIT', 'Fitter', 'Fitter', 2);
  addBatch('TECH', 'Technician', 'Technician', 2);

  const remainingHelpers = Math.max(2, site.staff - rows.length);
  addBatch('HELP', 'Helper', 'Helper', remainingHelpers);

  return rows;
}

export const INITIAL_EMPLOYEES: SiteEmployee[] = INITIAL_SITES.flatMap((site, idx) =>
  buildDefaultEmployeesForSite(site, idx)
);

export const INITIAL_OHTS: OhtRecord[] = [
  {
    id: 'OHT-01',
    siteId: 'SITE-05',
    zone: 'Zone A',
    operatorCode: 'VO-01',
    operatorName: 'Valve Operator - 01',
    meterId: 'BFM-KUT-01',
    minMaxFlow: '140 – 260 kL/day',
    currentReading: 18420.5,
    prevReading: 18235.0,
    lastSubmitted: '09 Dec, 06:32 AM',
    photoStatus: 'PHOTO SUBMITTED',
    photoFilename: 'BFM_KUT01_09DEC_0632.jpg',
    history: [
      { dateShift: '09 Dec · Morning', prevKl: 18235.0, currKl: 18420.5, netFlowKl: 185.5, submittedBy: 'VO-01', submittedByName: 'Valve Operator - 01', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT01_09DEC_0632.jpg' },
      { dateShift: '08 Dec · Evening', prevKl: 18110.0, currKl: 18235.0, netFlowKl: 125.0, submittedBy: 'VO-01', submittedByName: 'Valve Operator - 01', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT01_08DEC_1810.jpg' },
    ],
  },
  {
    id: 'OHT-02',
    siteId: 'SITE-05',
    zone: 'Zone A',
    operatorCode: 'VO-02',
    operatorName: 'Valve Operator - 02',
    meterId: 'BFM-KUT-02',
    minMaxFlow: '110 – 220 kL/day',
    currentReading: 12190.0,
    prevReading: 12042.5,
    lastSubmitted: '09 Dec, 06:40 AM',
    photoStatus: 'PHOTO SUBMITTED',
    photoFilename: 'BFM_KUT02_09DEC_0640.jpg',
    history: [
      { dateShift: '09 Dec · Morning', prevKl: 12042.5, currKl: 12190.0, netFlowKl: 147.5, submittedBy: 'VO-02', submittedByName: 'Valve Operator - 02', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT02_09DEC_0640.jpg' },
      { dateShift: '08 Dec · Evening', prevKl: 11930.0, currKl: 12042.5, netFlowKl: 112.5, submittedBy: 'VO-02', submittedByName: 'Valve Operator - 02', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT02_08DEC_1805.jpg' },
    ],
  },
  {
    id: 'OHT-03',
    siteId: 'SITE-05',
    zone: 'Zone B',
    operatorCode: 'VO-03',
    operatorName: 'Valve Operator - 03',
    meterId: 'BFM-KUT-03',
    minMaxFlow: '120 – 240 kL/day',
    currentReading: null,
    prevReading: 11420.0,
    lastSubmitted: '08 Dec, 06:15 PM',
    photoStatus: 'PHOTO NOT SUBMITTED',
    history: [
      { dateShift: '09 Dec · Morning', prevKl: 11420.0, currKl: null, netFlowKl: null, submittedBy: 'VO-03', submittedByName: 'Valve Operator - 03', photoStatus: 'PHOTO NOT SUBMITTED' },
      { dateShift: '08 Dec · Evening', prevKl: 11334.5, currKl: 11420.0, netFlowKl: 85.5, submittedBy: 'VO-03', submittedByName: 'Valve Operator - 03', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT03_08DEC_1815.jpg' },
      { dateShift: '08 Dec · Morning', prevKl: 11240.0, currKl: 11334.5, netFlowKl: 94.5, submittedBy: 'VO-03', submittedByName: 'Valve Operator - 03', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT03_08DEC_0630.jpg' },
    ],
  },
  {
    id: 'OHT-04',
    siteId: 'SITE-05',
    zone: 'Sector B',
    operatorCode: 'VO-04',
    operatorName: 'Valve Operator - 04',
    meterId: 'BFM-KUT-04',
    minMaxFlow: '130 – 250 kL/day',
    currentReading: 15004.7,
    prevReading: 14820.5,
    lastSubmitted: '09 Dec, 06:45 AM',
    photoStatus: 'PHOTO SUBMITTED',
    photoFilename: 'IMG_BFM_KUT04_0645.jpg',
    history: [
      { dateShift: '09 Dec · Morning', prevKl: 14820.5, currKl: 15004.7, netFlowKl: 184.2, submittedBy: 'VO-04', submittedByName: 'Valve Operator - 04', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'IMG_BFM_KUT04_0645.jpg' },
      { dateShift: '08 Dec · Evening', prevKl: 14695.0, currKl: 14820.5, netFlowKl: 125.5, submittedBy: 'VO-04', submittedByName: 'Valve Operator - 04', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'IMG_BFM_KUT04_1815.jpg' },
    ],
  },
  {
    id: 'OHT-05',
    siteId: 'SITE-05',
    zone: 'Sector C',
    operatorCode: 'VO-05',
    operatorName: 'Valve Operator - 05',
    meterId: 'BFM-KUT-05',
    minMaxFlow: '100 – 210 kL/day',
    currentReading: 9650.2,
    prevReading: 9518.0,
    lastSubmitted: '09 Dec, 06:50 AM',
    photoStatus: 'PHOTO SUBMITTED',
    photoFilename: 'BFM_KUT05_09DEC_0650.jpg',
    history: [
      { dateShift: '09 Dec · Morning', prevKl: 9518.0, currKl: 9650.2, netFlowKl: 132.2, submittedBy: 'VO-05', submittedByName: 'Valve Operator - 05', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT05_09DEC_0650.jpg' },
    ],
  },
  {
    id: 'OHT-06',
    siteId: 'SITE-05',
    zone: 'Sector D',
    operatorCode: 'VO-06',
    operatorName: 'Valve Operator - 06',
    meterId: 'BFM-KUT-06',
    minMaxFlow: '120 – 230 kL/day',
    currentReading: null,
    prevReading: 13410.8,
    lastSubmitted: '08 Dec, 06:20 PM',
    photoStatus: 'PHOTO NOT SUBMITTED',
    history: [
      { dateShift: '09 Dec · Morning', prevKl: 13410.8, currKl: null, netFlowKl: null, submittedBy: 'VO-06', submittedByName: 'Valve Operator - 06', photoStatus: 'PHOTO NOT SUBMITTED' },
      { dateShift: '08 Dec · Evening', prevKl: 13290.0, currKl: 13410.8, netFlowKl: 120.8, submittedBy: 'VO-06', submittedByName: 'Valve Operator - 06', photoStatus: 'PHOTO SUBMITTED', photoFilename: 'BFM_KUT06_08DEC_1820.jpg' },
    ],
  },
];

export function buildDefaultPumpsForSite(site: SiteInfo): PumpRecord[] {
  const code = SITE_CODE_MAP[site.id] || site.id.replace('SITE-', 'S');
  if (site.id === 'SITE-05') {
    return [
      {
        id: 'PMP-KUT-01',
        siteId: 'SITE-05',
        station: 'IPS-01',
        pumpName: 'Pump-01',
        spec: '125 HP Centrifugal',
        meterId: 'EM-KUT-01',
        operatorCode: 'PO-01',
        operatorName: 'Pump Operator - 01',
        status: 'Running',
        runningHoursToday: 10.5,
        idleHoursToday: 13.5,
        energyMeterKwh: 46190,
        energyUsedToday: 1040,
        breakdowns30d: 0,
        photoStatus: 'PHOTO SUBMITTED',
        weeklyHours: [
          { date: '03 Dec', run: 18, idle: 6 },
          { date: '04 Dec', run: 17, idle: 7 },
          { date: '05 Dec', run: 19, idle: 5 },
          { date: '06 Dec', run: 16, idle: 8 },
          { date: '07 Dec', run: 18, idle: 6 },
          { date: '08 Dec', run: 18.5, idle: 5.5 },
          { date: '09 Dec', run: 10.5, idle: 13.5 },
        ],
      },
      {
        id: 'PMP-KUT-02',
        siteId: 'SITE-05',
        station: 'IPS-01',
        pumpName: 'Pump-02',
        spec: '125 HP Centrifugal',
        meterId: 'EM-KUT-02',
        operatorCode: 'PO-01',
        operatorName: 'Pump Operator - 01',
        status: 'Running',
        runningHoursToday: 0,
        idleHoursToday: 24,
        energyMeterKwh: 48210,
        energyUsedToday: 1120,
        breakdowns30d: 0,
        photoStatus: 'PHOTO SUBMITTED',
        weeklyHours: [
          { date: '03 Dec', run: 19, idle: 5 },
          { date: '04 Dec', run: 18, idle: 6 },
          { date: '05 Dec', run: 20, idle: 4 },
          { date: '06 Dec', run: 17, idle: 7 },
          { date: '07 Dec', run: 18.5, idle: 5.5 },
          { date: '08 Dec', run: 19.5, idle: 4.5 },
          { date: '09 Dec', run: 12.0, idle: 12.0 },
        ],
      },
      {
        id: 'PMP-KUT-03',
        siteId: 'SITE-05',
        station: 'IPS-02',
        pumpName: 'Pump-03',
        spec: '90 HP Submersible',
        meterId: 'EM-KUT-03',
        operatorCode: 'PO-02',
        operatorName: 'Pump Operator - 02',
        status: 'Idle',
        runningHoursToday: 0,
        idleHoursToday: 24,
        energyMeterKwh: 32940,
        energyUsedToday: 860,
        breakdowns30d: 1,
        photoStatus: 'PHOTO NOT SUBMITTED',
        weeklyHours: [
          { date: '03 Dec', run: 15, idle: 9 },
          { date: '04 Dec', run: 16, idle: 8 },
          { date: '05 Dec', run: 16, idle: 8 },
          { date: '06 Dec', run: 14, idle: 10 },
          { date: '07 Dec', run: 17, idle: 7 },
          { date: '08 Dec', run: 16.5, idle: 7.5 },
          { date: '09 Dec', run: 16.0, idle: 8.0 },
        ],
      },
      {
        id: 'PMP-KUT-04',
        siteId: 'SITE-05',
        station: 'IPS-02',
        pumpName: 'Pump-04',
        spec: '90 HP Submersible',
        meterId: 'EM-KUT-04',
        operatorCode: 'PO-02',
        operatorName: 'Pump Operator - 02',
        status: 'Running',
        runningHoursToday: 8.5,
        idleHoursToday: 15.5,
        energyMeterKwh: 31420,
        energyUsedToday: 780,
        breakdowns30d: 0,
        photoStatus: 'PHOTO SUBMITTED',
        weeklyHours: [
          { date: '03 Dec', run: 14, idle: 10 },
          { date: '04 Dec', run: 15, idle: 9 },
          { date: '05 Dec', run: 15, idle: 9 },
          { date: '06 Dec', run: 14, idle: 10 },
          { date: '07 Dec', run: 16, idle: 8 },
          { date: '08 Dec', run: 15.5, idle: 8.5 },
          { date: '09 Dec', run: 8.5, idle: 15.5 },
        ],
      },
    ];
  }

  return [1, 2, 3, 4].map((num) => {
    const padded = String(num).padStart(2, '0');
    const isKhuraiPump2 = site.id === 'SITE-07' && num === 2;
    const opNum = num <= 2 ? '01' : '02';
    return {
      id: `PMP-${code}-${padded}`,
      siteId: site.id,
      station: num <= 2 ? 'IPS-01' : 'IPS-02',
      pumpName: `Pump-${padded}`,
      spec: num <= 2 ? '100 HP Centrifugal' : '75 HP Submersible',
      meterId: `EM-${code}-${padded}`,
      operatorCode: `PO-${opNum}`,
      operatorName: `Pump Operator - ${opNum}`,
      status: isKhuraiPump2 ? 'Breakdown' : 'Running',
      runningHoursToday: isKhuraiPump2 ? 2.0 : 14.0,
      idleHoursToday: isKhuraiPump2 ? 22.0 : 10.0,
      energyMeterKwh: 29110 + num * 1120,
      energyUsedToday: isKhuraiPump2 ? 140 : 720,
      breakdowns30d: isKhuraiPump2 ? 2 : 0,
      photoStatus: num === 1 ? 'PHOTO SUBMITTED' : 'PHOTO NOT SUBMITTED',
      weeklyHours: [
        { date: '03 Dec', run: 15, idle: 9 },
        { date: '04 Dec', run: 16, idle: 8 },
        { date: '05 Dec', run: 15, idle: 9 },
        { date: '06 Dec', run: 16, idle: 8 },
        { date: '07 Dec', run: 15, idle: 9 },
        { date: '08 Dec', run: 14, idle: 10 },
        { date: '09 Dec', run: isKhuraiPump2 ? 2 : 14, idle: isKhuraiPump2 ? 22 : 10 },
      ],
    };
  });
}

export const INITIAL_PUMPS: PumpRecord[] = INITIAL_SITES.flatMap((s) => buildDefaultPumpsForSite(s));

export const INITIAL_PUMP_OPERATIONS: PumpDailyOperation[] = [
  {
    id: `${TODAY_ISO}__PMP-KUT-01`,
    date: TODAY_ISO,
    siteId: 'SITE-05',
    plantName: 'Kuthuliya (Rewa)',
    station: 'IPS-01',
    pumpId: 'PMP-KUT-01',
    pumpName: 'Pump-01',
    operatorCode: 'PO-01',
    operatorName: 'Pump Operator - 01',
    startTime: '05:30',
    startLocked: true,
    startSubmittedAt: `${TODAY_ISO} 05:32 AM`,
    stopTime: '16:00',
    stopLocked: true,
    stopSubmittedAt: `${TODAY_ISO} 04:02 PM`,
    isOvernight: false,
    runningHoursAuto: 10.5,
    runningDurationLabel: '10h 30m',
    flowMeter: {
      reading: 24810.5,
      photoDataUrl: makeMeterSvgPreview('FLOW METER · PMP-KUT-01', '24810.5 m³', '#0f172a'),
      photoFilename: 'FLOW_PMP_KUT_01.jpg',
      submittedAt: `${TODAY_ISO} 04:04 PM`,
      submittedById: 'PO-01',
      locked: true,
      status: 'Approved',
      lastReviewedBy: 'Sanjeev & KK Tripathi (PI)',
      lastReviewedAt: `${TODAY_ISO} 04:15 PM`,
      history: [
        {
          reading: 24810.5,
          photoDataUrl: makeMeterSvgPreview('FLOW METER · PMP-KUT-01', '24810.5 m³', '#0f172a'),
          photoFilename: 'FLOW_PMP_KUT_01.jpg',
          submittedAt: `${TODAY_ISO} 04:04 PM`,
          submittedById: 'PO-01',
          submittedByName: 'Pump Operator - 01',
          actionLabel: 'Original Submission',
        },
      ],
    },
    bulkMeter: {
      reading: 18940.0,
      photoDataUrl: makeMeterSvgPreview('BULK METER · PMP-KUT-01', '18940.0 kL', '#0c4a6e'),
      photoFilename: 'BULK_PMP_KUT_01.jpg',
      submittedAt: `${TODAY_ISO} 04:05 PM`,
      submittedById: 'PO-01',
      locked: true,
      status: 'Approved',
      lastReviewedBy: 'Sanjeev & KK Tripathi (PI)',
      lastReviewedAt: `${TODAY_ISO} 04:15 PM`,
      history: [
        {
          reading: 18940.0,
          photoDataUrl: makeMeterSvgPreview('BULK METER · PMP-KUT_01', '18940.0 kL', '#0c4a6e'),
          photoFilename: 'BULK_PMP_KUT_01.jpg',
          submittedAt: `${TODAY_ISO} 04:05 PM`,
          submittedById: 'PO-01',
          submittedByName: 'Pump Operator - 01',
          actionLabel: 'Original Submission',
        },
      ],
    },
    updatedAt: `${TODAY_ISO} 04:05 PM`,
  },
  {
    id: `${TODAY_ISO}__PMP-KUT-02`,
    date: TODAY_ISO,
    siteId: 'SITE-05',
    plantName: 'Kuthuliya (Rewa)',
    station: 'IPS-01',
    pumpId: 'PMP-KUT-02',
    pumpName: 'Pump-02',
    operatorCode: 'PO-01',
    operatorName: 'Pump Operator - 01',
    startTime: '06:15',
    startLocked: true,
    startSubmittedAt: `${TODAY_ISO} 06:17 AM`,
    stopTime: null,
    stopLocked: false,
    isOvernight: false,
    runningHoursAuto: 0,
    runningDurationLabel: 'Running Now',
    flowMeter: {
      reading: 31205.0,
      photoDataUrl: makeMeterSvgPreview('OFFICIAL FLOW · PMP-KUT-02', '31205.0 m³', '#0f172a'),
      photoFilename: 'FLOW_PMP_KUT_02_ORIG.jpg',
      submittedAt: `${TODAY_ISO} 08:30 AM`,
      submittedById: 'PO-01',
      locked: true,
      status: 'Pending Approval',
      pendingRevision: {
        reading: 31250.5,
        photoDataUrl: makeMeterSvgPreview('REVISED FLOW · PMP-KUT-02', '31250.5 m³', '#431407'),
        photoFilename: 'FLOW_PMP_KUT_02_REV.jpg',
        submittedAt: `${TODAY_ISO} 09:10 AM`,
        submittedById: 'PO-01',
        submittedByName: 'Pump Operator - 01',
        remarks: 'Digit 0 misread as 5 due to condensation on meter glass.',
      },
      history: [
        {
          reading: 31250.5,
          photoDataUrl: makeMeterSvgPreview('REVISED FLOW · PMP-KUT-02', '31250.5 m³', '#431407'),
          photoFilename: 'FLOW_PMP_KUT_02_REV.jpg',
          submittedAt: `${TODAY_ISO} 09:10 AM`,
          submittedById: 'PO-01',
          submittedByName: 'Pump Operator - 01',
          remarks: 'Digit 0 misread as 5 due to condensation on meter glass.',
          actionLabel: 'Resubmission Requested',
        },
        {
          reading: 31205.0,
          photoDataUrl: makeMeterSvgPreview('OFFICIAL FLOW · PMP-KUT-02', '31205.0 m³', '#0f172a'),
          photoFilename: 'FLOW_PMP_KUT_02_ORIG.jpg',
          submittedAt: `${TODAY_ISO} 08:30 AM`,
          submittedById: 'PO-01',
          submittedByName: 'Pump Operator - 01',
          actionLabel: 'Original Submission',
        },
      ],
    },
    bulkMeter: {
      reading: null,
      locked: false,
      status: 'Not Submitted',
      history: [],
    },
    updatedAt: `${TODAY_ISO} 09:10 AM`,
  },
  {
    id: `${TODAY_ISO}__PMP-KUT-04`,
    date: TODAY_ISO,
    siteId: 'SITE-05',
    plantName: 'Kuthuliya (Rewa)',
    station: 'IPS-02',
    pumpId: 'PMP-KUT-04',
    pumpName: 'Pump-04',
    operatorCode: 'PO-02',
    operatorName: 'Pump Operator - 02',
    startTime: '22:00',
    startLocked: true,
    startSubmittedAt: `${TODAY_ISO} 10:02 PM`,
    stopTime: '06:30',
    stopLocked: true,
    stopSubmittedAt: `${TODAY_ISO} 06:32 AM`,
    isOvernight: true,
    runningHoursAuto: 8.5,
    runningDurationLabel: '08h 30m (Overnight)',
    flowMeter: {
      reading: 14560.2,
      photoDataUrl: makeMeterSvgPreview('FLOW METER · PMP-KUT-04', '14560.2 m³', '#0f172a'),
      photoFilename: 'FLOW_PMP_KUT_04.jpg',
      submittedAt: `${TODAY_ISO} 06:35 AM`,
      submittedById: 'PO-02',
      locked: true,
      status: 'Approved',
      history: [
        {
          reading: 14560.2,
          photoDataUrl: makeMeterSvgPreview('FLOW METER · PMP-KUT-04', '14560.2 m³', '#0f172a'),
          photoFilename: 'FLOW_PMP_KUT_04.jpg',
          submittedAt: `${TODAY_ISO} 06:35 AM`,
          submittedById: 'PO-02',
          submittedByName: 'Pump Operator - 02',
          actionLabel: 'Original Submission',
        },
      ],
    },
    bulkMeter: {
      reading: 11220.4,
      photoDataUrl: makeMeterSvgPreview('BULK METER · PMP-KUT-04', '11220.4 kL', '#0c4a6e'),
      photoFilename: 'BULK_PMP_KUT_04.jpg',
      submittedAt: `${TODAY_ISO} 06:36 AM`,
      submittedById: 'PO-02',
      locked: true,
      status: 'Approved',
      history: [
        {
          reading: 11220.4,
          photoDataUrl: makeMeterSvgPreview('BULK METER · PMP-KUT-04', '11220.4 kL', '#0c4a6e'),
          photoFilename: 'BULK_PMP_KUT_04.jpg',
          submittedAt: `${TODAY_ISO} 06:36 AM`,
          submittedById: 'PO-02',
          submittedByName: 'Pump Operator - 02',
          actionLabel: 'Original Submission',
        },
      ],
    },
    updatedAt: `${TODAY_ISO} 06:36 AM`,
  },
];

export const INITIAL_ELECTRICITY_LOGS: ElectricityDailyLog[] = [
  {
    id: `${TODAY_ISO}__SITE-05__PO-02`,
    date: TODAY_ISO,
    time: '06:45 AM',
    siteId: 'SITE-05',
    siteName: 'Kuthuliya (Rewa)',
    operatorCode: 'PO-02',
    operatorName: 'Pump Operator - 02',
    reading: 84520.6,
    photoDataUrl: makeMeterSvgPreview('ENERGY METER · SITE-05', '84520.6 kWh', '#1e1b4b'),
    photoFilename: 'ELEC_PANEL_KUT_PO02.jpg',
    submittedAt: `${TODAY_ISO} 06:45 AM`,
    locked: true,
    status: 'Approved',
    history: [
      {
        actionLabel: 'Initial Submission (Locked)',
        reading: 84520.6,
        photoFilename: 'ELEC_PANEL_KUT_PO02.jpg',
        photoDataUrl: makeMeterSvgPreview('ENERGY METER · SITE-05', '84520.6 kWh', '#1e1b4b'),
        submittedAt: `${TODAY_ISO} 06:45 AM`,
        submittedById: 'PO-02',
      },
    ],
  },
];

export const INITIAL_PUMP_APPROVAL_AUDIT: PumpApprovalAuditEntry[] = [
  {
    id: 'PAUD-1001',
    date: TODAY_ISO,
    siteId: 'SITE-05',
    siteName: 'Kuthuliya (Rewa)',
    targetType: 'Flow Meter',
    targetId: 'PMP-KUT-02',
    targetLabel: 'IPS-01 · Pump-02 Flow Meter',
    operatorCode: 'PO-01',
    operatorName: 'Pump Operator - 01',
    action: 'Resubmitted',
    previousValue: '31205.0 m³',
    newValue: '31250.5 m³',
    remarks: 'Digit 0 misread as 5 due to condensation on meter glass.',
    actorId: 'PO-01',
    actorName: 'Pump Operator - 01',
    actorRole: 'Pump Operator',
    timestamp: `${TODAY_ISO} 09:10 AM`,
  },
];

export const INITIAL_TICKETS: MaintenanceTicket[] = [
  {
    id: 'CMP-2041',
    siteId: 'SITE-07',
    siteName: 'Khurai',
    equipment: 'IPS-01 Pump-02',
    priority: 'Critical',
    assignedTech: 'ELEC-01',
    status: 'Open',
    sla: 'Overdue (6h)',
    reportedAt: '09 Dec, 02:30 AM',
    description: 'Stator winding trip & bearing overheat on 100 HP centrifugal unit.',
  },
  {
    id: 'CMP-2039',
    siteId: 'SITE-04',
    siteName: 'Ranitalab (Rewa)',
    equipment: 'Motor-04',
    priority: 'High',
    assignedTech: 'FIT-01',
    status: 'In Progress',
    sla: 'Due Today',
    reportedAt: '08 Dec, 04:15 PM',
    description: 'Mechanical seal replacement and shaft alignment check underway.',
  },
  {
    id: 'CMP-2038',
    siteId: 'SITE-09',
    siteName: 'Khandwa',
    equipment: 'IPS-02 Starter Panel',
    priority: 'High',
    assignedTech: 'ELEC-02',
    status: 'Open',
    sla: 'Overdue (2h)',
    reportedAt: '08 Dec, 08:00 PM',
    description: 'VFD phase imbalance alarm on standby feeder.',
  },
  {
    id: 'CMP-2036',
    siteId: 'SITE-03',
    siteName: 'Barakothar (Rewa)',
    equipment: 'OHMBR-01 Dosing Pump',
    priority: 'Normal',
    assignedTech: 'TECH-02',
    status: 'In Progress',
    sla: 'Due Tomorrow',
    reportedAt: '08 Dec, 11:20 AM',
    description: 'Chlorine dosing diaphragm calibration.',
  },
  {
    id: 'CMP-2035',
    siteId: 'SITE-05',
    siteName: 'Kuthuliya (Rewa)',
    equipment: 'BFM-KUT-09',
    priority: 'Normal',
    assignedTech: 'TECH-01',
    status: 'Resolved',
    sla: 'Closed on time',
    reportedAt: '07 Dec, 09:10 AM',
    description: 'Ultrasonic bulk flow meter display cable re-terminated.',
  },
];

export const INITIAL_RA_BILLS: RaBill[] = [];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  { id: 'PI-05', siteId: 'SITE-05', name: 'Sanjeev & KK Tripathi', category: 'Plant Incharge', checkIn: '08:02 AM', checkOut: '05:15 PM', hours: '9h 13m', status: 'Present', statusType: 'success', method: 'Face', verification: 'Verified' },
  { id: 'SUP-01', siteId: 'SITE-05', name: 'Supervisor - 01', category: 'Supervisor', checkIn: '07:55 AM', checkOut: '05:00 PM', hours: '9h 05m', status: 'On Duty', statusType: 'accent', method: 'Face', verification: 'Verified' },
  { id: 'PO-01', siteId: 'SITE-05', name: 'Pump Operator - 01', category: 'Pump Operator', checkIn: '06:00 AM', checkOut: '02:05 PM', hours: '8h 05m', status: 'Present', statusType: 'success', method: 'Face', verification: 'Verified' },
  { id: 'VO-01', siteId: 'SITE-05', name: 'Valve Operator - 01', category: 'Valve Operator', checkIn: '06:18 AM', checkOut: '—', hours: 'Active', status: 'Pending Verification', statusType: 'warning', method: 'Manual', verification: 'Pending' },
  { id: 'ELEC-01', siteId: 'SITE-05', name: 'Electrician - 01', category: 'Electrician', checkIn: '08:30 AM', checkOut: '01:00 PM', hours: '4h 30m', status: 'Half Day', statusType: 'warning', method: 'Face', verification: 'Verified' },
  { id: 'FIT-01', siteId: 'SITE-05', name: 'Fitter - 01', category: 'Fitter', checkIn: '—', checkOut: '—', hours: '0h 00m', status: 'Paid Leave', statusType: 'accent', method: 'Manual', verification: 'Approved' },
  { id: 'TECH-01', siteId: 'SITE-05', name: 'Technician - 01', category: 'Technician', checkIn: '08:05 AM', checkOut: '05:10 PM', hours: '9h 05m', status: 'Compensatory Off', statusType: 'accent', method: 'Face', verification: 'Verified' },
  { id: 'HELP-01', siteId: 'SITE-05', name: 'Helper - 01', category: 'Helper', checkIn: '—', checkOut: '—', hours: '0h 00m', status: 'Absent', statusType: 'critical', method: 'Manual', verification: 'Unverified' },
  { id: 'PI-01', siteId: 'SITE-01', name: 'Amit Kumar', category: 'Plant Incharge', checkIn: '08:00 AM', checkOut: '05:00 PM', hours: '9h 00m', status: 'Present', statusType: 'success', method: 'Face', verification: 'Verified' },
];

export const INITIAL_SITE_PAYROLL: SitePayrollSummary[] = [
  { siteId: 'SITE-01', siteName: 'Damehdi', totalStaff: 42, presentToday: 40, attendancePct: 95.2, netPayable: 645000, status: 'Paid', paymentRef: 'NEFT-992814', piSalaryPaid: true, piSalaryMonth: 'Nov 2026', piSalaryRef: 'NEFT-992814' },
  { siteId: 'SITE-02', siteName: 'Kirgi', totalStaff: 38, presentToday: 36, attendancePct: 94.7, netPayable: 582000, status: 'Paid', paymentRef: 'NEFT-992819', piSalaryPaid: true, piSalaryMonth: 'Nov 2026', piSalaryRef: 'NEFT-992819' },
  { siteId: 'SITE-03', siteName: 'Barakothar (Rewa)', totalStaff: 44, presentToday: 41, attendancePct: 93.2, netPayable: 678000, status: 'Paid', paymentRef: 'NEFT-992825', piSalaryPaid: true, piSalaryMonth: 'Nov 2026', piSalaryRef: 'NEFT-992825' },
  { siteId: 'SITE-04', siteName: 'Ranitalab (Rewa)', totalStaff: 44, presentToday: 40, attendancePct: 90.9, netPayable: 671000, status: 'Pending Approval', paymentRef: '—', piSalaryPaid: false, piSalaryMonth: 'Nov 2026', piSalaryRef: '—' },
  { siteId: 'SITE-05', siteName: 'Kuthuliya (Rewa)', totalStaff: 54, presentToday: 51, attendancePct: 94.4, netPayable: 892500, status: 'Pending Approval', paymentRef: '—', piSalaryPaid: false, piSalaryMonth: 'Nov 2026', piSalaryRef: '—' },
  { siteId: 'SITE-06', siteName: 'Barhi', totalStaff: 36, presentToday: 34, attendancePct: 94.4, netPayable: 544000, status: 'Paid', paymentRef: 'NEFT-992831', piSalaryPaid: true, piSalaryMonth: 'Nov 2026', piSalaryRef: 'NEFT-992831' },
  { siteId: 'SITE-07', siteName: 'Khurai', totalStaff: 42, presentToday: 37, attendancePct: 88.1, netPayable: 628000, status: 'On Hold', paymentRef: 'Exception Review', piSalaryPaid: false, piSalaryMonth: 'Nov 2026', piSalaryRef: '—' },
  { siteId: 'SITE-08', siteName: 'Dhanora', totalStaff: 36, presentToday: 33, attendancePct: 91.7, netPayable: 548000, status: 'Pending Approval', paymentRef: '—', piSalaryPaid: false, piSalaryMonth: 'Nov 2026', piSalaryRef: '—' },
  { siteId: 'SITE-09', siteName: 'Khandwa', totalStaff: 42, presentToday: 38, attendancePct: 90.5, netPayable: 651500, status: 'Pending Approval', paymentRef: '—', piSalaryPaid: false, piSalaryMonth: 'Nov 2026', piSalaryRef: '—' },
];

export const INITIAL_LEAVES: LeaveRequest[] = [
  {
    id: 'LV-101',
    empId: 'VO-04',
    empName: 'Valve Operator - 04',
    siteId: 'SITE-05',
    leaveType: 'Emergency Leave',
    dates: '10–11 Dec 2026',
    days: 2,
    reason: 'Family medical travel',
    status: 'Pending',
  },
  {
    id: 'LV-102',
    empId: 'HELP-03',
    empName: 'Helper - 03',
    siteId: 'SITE-05',
    leaveType: 'Casual Leave',
    dates: '12 Dec 2026',
    days: 1,
    reason: 'Personal documentation at Tehsil office',
    status: 'Pending',
  },
];

export function buildDefaultBiometricDevices(sites: SiteInfo[]): BiometricDevice[] {
  const devices: BiometricDevice[] = [];
  sites.forEach((site) => {
    const code = SITE_CODE_MAP[site.id] || site.id.replace('SITE-', 'S');
    devices.push({
      id: `BIO-${code}-INT-01`,
      deviceName: `${site.name} Intake Biometric Terminal`,
      siteId: site.id,
      siteName: site.name,
      locationType: 'Intake',
      exactPlace: 'Raw Water Intake Pump House Gate',
      siteLocation: `${site.name} · Intake (Raw Water Intake Pump House Gate)`,
      deviceType: 'Face',
      manufacturer: 'eSSL',
      model: 'uFace-302',
      status: 'Not Configured',
      lastSync: 'Not configured',
      active: true,
    });
    devices.push({
      id: `BIO-${code}-WTP-01`,
      deviceName: `${site.name} WTP Biometric Terminal`,
      siteId: site.id,
      siteName: site.name,
      locationType: 'WTP',
      exactPlace: 'WTP Main Control Room Entrance',
      siteLocation: `${site.name} · WTP (WTP Main Control Room Entrance)`,
      deviceType: 'Fingerprint',
      manufacturer: 'Mantra',
      model: 'MFSTAB-II',
      status: 'Not Configured',
      lastSync: 'Not configured',
      active: true,
    });
  });
  return devices;
}

export const INITIAL_DEVICES: BiometricDevice[] = buildDefaultBiometricDevices(INITIAL_SITES);

export const INITIAL_SYSTEM_AUDIT: SystemAuditEntry[] = [
  {
    id: 'SYS-ARC-001',
    category: 'User Archive',
    actorId: 'SYSTEM',
    actorName: 'System Migration',
    actorRole: 'Enterprise Admin',
    targetId: 'OMH-01',
    targetName: 'J. Satish K Rao',
    action: 'Role & Account Shifted (OMH-01 Removed → MD Created)',
    oldValue: 'Username: OMH-01 · Role: O&M Head (Mr. Satish K. Rao)',
    newValue: 'Username: MDJSKRAO · Role: MD (J. Satish K Rao)',
    timestamp: '2026-12-10 09:00 AM',
  },
  {
    id: 'SYS-ARC-002',
    category: 'User Archive',
    actorId: 'SYSTEM',
    actorName: 'System Migration',
    actorRole: 'Enterprise Admin',
    targetId: 'OMH-02',
    targetName: 'Sushil Kumar Tiwari',
    action: 'Role & Account Shifted (OMH-02 Removed → CEO Created)',
    oldValue: 'Username: OMH-02 · Role: O&M Head (Mr. Sushil Kumar Tiwari)',
    newValue: 'Username: CEOSKT · Role: CEO (Sushil Kumar Tiwari)',
    timestamp: '2026-12-10 09:00 AM',
  },
];

export const INITIAL_ASSIGNMENT_AUDIT: OhtAssignmentAuditEntry[] = [
  {
    id: 'AUD-1001',
    siteId: 'SITE-05',
    siteName: 'Kuthuliya (Rewa)',
    ohtAssetId: 'AST-KUT-OHT-01',
    ohtName: 'OHT-01',
    previousOperatorCode: null,
    previousOperatorName: null,
    newOperatorCode: 'VO-01',
    newOperatorName: 'Valve Operator - 01',
    changedById: 'PI-05',
    changedByName: 'Sanjeev & KK Tripathi',
    changedByRole: 'Plant Incharge',
    timestamp: '01 Apr 2026, 09:00 AM',
    action: 'Assigned',
  },
];

export const INITIAL_NOTIFICATIONS: PortalNotification[] = [
  { id: 'N1', title: 'Critical Pump Breakdown · Khurai', detail: 'CMP-2041 IPS-01 Pump-02 overdue by 6h', time: '14m ago', tone: 'critical', unread: true, targetView: 'maintenance', audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'], siteId: 'SITE-07', ticketId: 'CMP-2041', problemCategory: 'Pumps' },
  { id: 'N3', title: 'OHT-03 Morning Photo Pending', detail: 'BFM-KUT-03 awaiting photo from VO-03', time: '48m ago', tone: 'warning', unread: true, targetView: 'oht-tracker', audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'], siteId: 'SITE-05', ohtId: 'KUT-OHT-03' },
  { id: 'N4', title: 'Kuthuliya Payroll Batch Pending', detail: 'Net payable ₹8,92,500 awaiting executive approval', time: '1h ago', tone: 'accent', unread: true, targetView: 'site-staff-hrms', audienceRoles: ['MD', 'CEO', 'OMH', 'HO'], siteId: 'SITE-05' },
  { id: 'N5', title: 'Starter Panel Alert · Khandwa', detail: 'CMP-2038 IPS-02 VFD phase imbalance', time: '2h ago', tone: 'critical', unread: true, targetView: 'maintenance', audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'], siteId: 'SITE-09', ticketId: 'CMP-2038', problemCategory: 'IPS' },
  { id: 'N6', title: 'Leave Request · VO-04', detail: 'Emergency leave (10–11 Dec) waiting approval', time: '3h ago', tone: 'warning', unread: true, targetView: 'salary-leave', audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'], siteId: 'SITE-05' },
  { id: 'N7', title: 'Face Check-In Verified · PO-01', detail: 'Kuthuliya morning shift liveness passed', time: '4h ago', tone: 'success', unread: true, targetView: 'hrms-attendance', audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'], siteId: 'SITE-05' },
];

export function buildDefaultSiteCorrespondences(sites: SiteInfo[]): SiteCorrespondenceItem[] {
  const result: SiteCorrespondenceItem[] = [];
  for (const site of sites) {
    if (site.archived) continue;
    const shortCode = site.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || site.id;
    const siteTag = `${site.id}-${shortCode}`;
    result.push({
      id: `SCOR-${site.id}-IN-01`,
      siteId: site.id,
      siteName: site.name,
      refNo: `MPJNM/OM/${shortCode}/2026/101`,
      direction: 'Inward',
      date: '2026-12-08',
      party: 'Executive Engineer (O&M), MPJNM',
      fromParty: 'Executive Engineer (O&M), MPJNM',
      toParty: `Plant Incharge, ${site.name} (${site.id})`,
      subject: `Monthly Water Quality, Residual Chlorine & Daily Treated Output Review — ${site.name} (${site.cap})`,
      category: 'Technical',
      letterReference: `MPJNM/OM/${shortCode}/2026/088`,
      recipientEmail: 'ee.om.mpjnm@mp.gov.in',
      emailLink: `mailto:ee.om.mpjnm@mp.gov.in?subject=${encodeURIComponent(`Re: MPJNM/OM/${shortCode}/2026/101 - ${site.name}`)}`,
      status: 'Action Pending',
      remarks: 'Compliance report & signed copy submission requested.',
      hasDraft: false,
      hasFinalCopy: false,
    });
    result.push({
      id: `SCOR-${site.id}-OUT-01`,
      siteId: site.id,
      siteName: site.name,
      refNo: `CMR/OM/${shortCode}/2026/201`,
      direction: 'Outward',
      date: '2026-12-10',
      party: 'Executive Engineer (O&M), MPJNM',
      fromParty: `CMR Infrastructure — ${site.name} (${site.id})`,
      toParty: 'Executive Engineer (O&M), MPJNM',
      subject: `Submission of Operational Performance, Pump Running Hours & SCADA Status — ${site.name}`,
      category: 'Technical',
      letterReference: `MPJNM/OM/${shortCode}/2026/101`,
      recipientEmail: 'ee.om.mpjnm@mp.gov.in',
      emailLink: `mailto:ee.om.mpjnm@mp.gov.in?subject=${encodeURIComponent(`CMR/OM/${shortCode}/2026/201 - ${site.name}`)}`,
      status: 'For Record',
      remarks: `Prepared for ${siteTag} O&M record.`,
      hasDraft: true,
      hasFinalCopy: false,
      draftDoc: {
        letterhead: '',
        letterSubhead: '',
        recipientDesignation: 'The Executive Engineer (O&M), MP Jal Nigam Maryadit',
        recipientAddress: `${site.group === 'Rewa' ? 'Rewa Cluster Office' : 'Regional PIU Office'}\nMadhya Pradesh`,
        salutation: 'Respected Sir / Madam,',
        bodyText: `With reference to your office communication MPJNM/OM/${shortCode}/2026/101, we are pleased to submit the operational status, treated water quality test logs, pump-motor running hours, and OHT distribution monitoring report for ${site.name} (${site.cap}).\n\nPlant Incharge ${site.incharge} and the site O&M team are ensuring continuous supply across all OHT zones as per service level benchmarks.\n\nSubmitted for your kind information and official record.`,
        enclosures: `1. Daily Treated Water & Chlorine Log (${site.name})\n2. Pump & OHT Meter Reading Summary`,
        signatoryName: site.incharge || 'Plant Incharge',
        signatoryDesignation: `Plant Incharge · ${site.name} (${site.id})`,
        ccList: '1. Head Office O&M Monitoring Cell, CMR Infrastructure\n2. Site Record File',
        fontFamily: 'Times New Roman',
        fontSizePt: 12,
        pageSize: 'A4',
        orientation: 'portrait',
        bodyAlign: 'justify',
        letterheadSpaceMm: 51,
        tables: [],
        updatedAt: '2026-12-10',
        updatedBy: site.incharge || 'HO Team',
      },
    });
  }
  return result;
}

