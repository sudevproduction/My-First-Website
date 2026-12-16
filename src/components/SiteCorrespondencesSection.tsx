import React, { useMemo } from 'react';
import { usePortal } from '../context/PortalContext';
import { SiteInfo } from '../types';
import { CorrespondenceContextInfo } from '../utils/correspondenceExport';
import { SharedCorrespondencesWorkspace } from './ProjectSiteModules';

export const SiteCorrespondencesSection: React.FC<{
  site: SiteInfo;
  q: string;
}> = ({ site, q }) => {
  const {
    state,
    currentUser,
    saveSiteCorrespondence,
    updateSiteCorrespondence,
    deleteSiteCorrespondence,
    uploadSiteCorrespondencePdf,
    fetchSiteCorrespondencePdfBlob,
    showToast,
  } = usePortal();

  const contextInfo: CorrespondenceContextInfo = useMemo(
    () => ({
      id: site.id,
      code: site.id,
      name: `${site.name} (${site.cap})`,
      location: site.group === 'Rewa' ? 'Rewa Cluster, Madhya Pradesh' : 'Madhya Pradesh',
      client: 'MP Jal Nigam Maryadit (MPJNM)',
      contractNo: `O&M/${site.id}`,
      pmcConsultant: 'HO O&M Monitoring Cell',
      projectManager: site.incharge,
    }),
    [site]
  );

  const siteItems = useMemo(
    () => state.siteCorrespondences.filter((c) => c.siteId === site.id),
    [state.siteCorrespondences, site.id]
  );

  return (
    <SharedCorrespondencesWorkspace
      contextInfo={contextInfo}
      items={siteItems}
      q={q}
      actorName={currentUser?.name || site.incharge || 'Plant Incharge'}
      registerTitlePrefix="O&M Site Correspondences"
      onSaveCorrespondence={async (payload, successMsg) => {
        const res = await saveSiteCorrespondence(site.id, payload, successMsg);
        if (!res.ok) return { ok: false, error: res.error };
        return { ok: true, saved: res.correspondence };
      }}
      onUpdateCorrespondence={async (correspondenceId, payload, successMsg) => {
        const res = await updateSiteCorrespondence(site.id, correspondenceId, payload, successMsg);
        return { ok: res.ok, error: res.error };
      }}
      onDeleteCorrespondence={async (correspondenceId, successMsg) => {
        const res = await deleteSiteCorrespondence(site.id, correspondenceId, successMsg);
        return { ok: res.ok, error: res.error };
      }}
      onUploadSignedPdf={(correspondenceId, file) =>
        uploadSiteCorrespondencePdf({
          siteId: site.id,
          correspondenceId,
          file,
        })
      }
      onFetchPdfBlob={(correspondenceId) =>
        fetchSiteCorrespondencePdfBlob(site.id, correspondenceId)
      }
      showToast={showToast}
    />
  );
};
