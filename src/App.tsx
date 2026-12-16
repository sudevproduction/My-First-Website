import React from 'react';
import { PortalLayout } from './components/PortalLayout';
import { PortalProvider, usePortal } from './context/PortalContext';
import { ExportCenterView } from './views/ExportCenterView';
import { FaceCheckInView } from './views/FaceCheckInView';
import { HoRaBillDashboardView } from './views/HoRaBillDashboardView';
import { HrmsAttendanceView } from './views/HrmsAttendanceView';
import { LoginView } from './views/LoginView';
import { MaintenanceRegisterView } from './views/MaintenanceRegisterView';
import { OhtTrackerView } from './views/OhtTrackerView';
import { OmHeadDashboardView } from './views/OmHeadDashboardView';
import { PortalSelectorView } from './views/PortalSelectorView';
import { ProjectSiteView } from './views/ProjectSiteView';
import { PumpDetailsView } from './views/PumpDetailsView';
import { PumpOperatorFormView } from './views/PumpOperatorFormView';
import { RaBillEditorView } from './views/RaBillEditorView';
import { SalaryLeaveView } from './views/SalaryLeaveView';
import { SiteDashboardView } from './views/SiteDashboardView';
import { SiteProblemTrackerView } from './views/SiteProblemTrackerView';
import { SiteStaffHrmsView } from './views/SiteStaffHrmsView';
import { UserDevicesView } from './views/UserDevicesView';
import { ValveOperatorFormView } from './views/ValveOperatorFormView';

const PortalRouter: React.FC = () => {
  const { state, currentUser, hasDualPortalChoice } = usePortal();

  if (!currentUser || state.activeView === 'login') {
    return <LoginView />;
  }

  if (state.activeView === 'portal-selector' && hasDualPortalChoice(currentUser.role)) {
    return <PortalSelectorView />;
  }

  const renderView = () => {
    if (currentUser.role === 'VO') {
      return <ValveOperatorFormView />;
    }
    if (currentUser.role === 'PO') {
      return state.activeView === 'face-checkin' ? <FaceCheckInView /> : <PumpOperatorFormView />;
    }
    if (currentUser.role === 'STAFF') {
      const isSup = `${currentUser.designation || ''} ${currentUser.roleLabel || ''}`
        .toLowerCase()
        .includes('supervisor');
      if (isSup && state.activeView === 'site-dashboard') {
        return <SiteDashboardView />;
      }
      return <HrmsAttendanceView />;
    }
    switch (state.activeView) {
      case 'om-dashboard':
        return <OmHeadDashboardView />;
      case 'site-dashboard':
        return <SiteDashboardView />;
      case 'problem-tracker':
        return <SiteProblemTrackerView />;
      case 'oht-tracker':
        return <OhtTrackerView />;
      case 'pump-details':
        return <PumpDetailsView />;
      case 'ho-ra-bills':
        return <HoRaBillDashboardView />;
      case 'ra-bill-editor':
        return <RaBillEditorView />;
      case 'site-staff-hrms':
        return <SiteStaffHrmsView />;
      case 'hrms-attendance':
        return <HrmsAttendanceView />;
      case 'salary-leave':
        return <SalaryLeaveView />;
      case 'face-checkin':
        return <FaceCheckInView />;
      case 'maintenance':
        return <MaintenanceRegisterView />;
      case 'export-center':
        return <ExportCenterView />;
      case 'user-devices':
        return <UserDevicesView />;
      case 'pump-operator-form':
        return <PumpOperatorFormView />;
      case 'valve-operator-form':
        return <ValveOperatorFormView />;
      case 'project-site':
        return hasDualPortalChoice(currentUser.role) ? (
          <ProjectSiteView />
        ) : (
          <OmHeadDashboardView />
        );
      default:
        return <OmHeadDashboardView />;
    }
  };

  return <PortalLayout>{renderView()}</PortalLayout>;
};

export default function App() {
  return (
    <PortalProvider>
      <PortalRouter />
    </PortalProvider>
  );
}
