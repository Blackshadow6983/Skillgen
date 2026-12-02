import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Mail, QrCode, School, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';

export const StudentInstitutePortalView: React.FC = () => {
  const [invitations, setInvitations] = useState<any[]>([]);
  const [myInstitutes, setMyInstitutes] = useState<any>({ enrollments: [], certificates: [] });
  const [qrToken, setQrToken] = useState('');
  const [consentChecked, setConsentChecked] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [invs, instData] = await Promise.all([
        api.getMyInvitations().catch(() => []),
        api.getMyEnrolledInstitutes().catch(() => ({ enrollments: [], certificates: [] })),
      ]);
      setInvitations(invs || []);
      setMyInstitutes(instData || { enrollments: [], certificates: [] });
    } catch (e: any) {
      setError(e?.message || 'Failed to load institute portal');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleScanQR = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await api.scanAttendanceQR(qrToken);
      setNotice(`${res.message} (${res.session_title})`);
      setQrToken('');
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRespondInvite = async (invId: string, action: 'accept' | 'decline') => {
    setError(null);
    setNotice(null);
    try {
      await api.respondToInvitation(invId, action, action === 'accept' ? Boolean(consentChecked[invId]) : false);
      setNotice(`Invitation ${action}ed`);
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
          <School className="w-6 h-6 text-[#252525]" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#252525]">My Institutes & QR Attendance</h1>
          <p className="text-sm text-[#686761]">
            Accept institute invitations with explicit consent, mark attendance via dynamic QR tokens, and view verified certificates
          </p>
        </div>
      </div>

      {notice && (
        <div className="bg-white border border-[#252525] text-[#252525] px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-[#FAF9F6] border border-[#92918A] text-[#252525] px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* QR Attendance Scanner / Token Entry */}
        <form onSubmit={handleScanQR} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <QrCode className="w-4 h-4" /> Mark Attendance via QR Token
          </h2>
          <p className="text-xs text-[#686761]">
            Enter or scan the live QR attendance token displayed by your trainer before it expires.
          </p>
          <div className="flex gap-2">
            <input
              required
              className="flex-1 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] font-mono"
              placeholder="Paste QR attendance token..."
              value={qrToken}
              onChange={(e) => setQrToken(e.target.value)}
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
              Check In
            </button>
          </div>
        </form>

        {/* Pending Invitations */}
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Mail className="w-4 h-4" /> Institute Invitations ({invitations.length})
          </h2>
          {invitations.length === 0 ? (
            <p className="text-sm text-[#92918A]">No institute invitations right now.</p>
          ) : (
            <div className="space-y-3">
              {invitations.map((inv) => (
                <div key={inv.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#252525]">{inv.institute_name}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">{inv.status}</span>
                  </div>
                  <p className="text-xs text-[#686761]">
                    Role: {inv.invitee_role} {inv.programme_title ? `• ${inv.programme_title}` : ''} {inv.batch_name ? `(${inv.batch_name})` : ''}
                  </p>
                  {inv.status === 'pending' && (
                    <>
                      <label className="flex items-start gap-2 text-xs text-[#252525] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(consentChecked[inv.id])}
                          onChange={(e) => setConsentChecked({ ...consentChecked, [inv.id]: e.target.checked })}
                          className="mt-0.5"
                        />
                        <span>{inv.consent_text}</span>
                      </label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleRespondInvite(inv.id, 'accept')}
                          className="px-3 py-1.5 rounded bg-[#252525] text-white text-xs font-medium"
                        >
                          Accept & Consent
                        </button>
                        <button
                          onClick={() => handleRespondInvite(inv.id, 'decline')}
                          className="px-3 py-1.5 rounded border border-[#E2E0D9] text-[#252525] text-xs"
                        >
                          Decline
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Enrolled Institutes & Certificates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Enrolled Institutes & Consent
          </h2>
          {(myInstitutes.enrollments || []).length === 0 ? (
            <p className="text-sm text-[#92918A]">You are not enrolled in any institute batches yet.</p>
          ) : (
            <div className="space-y-2">
              {myInstitutes.enrollments.map((enr: any) => (
                <div key={enr.enrollment_id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#252525]">{enr.institute_name}</p>
                    <p className="text-xs text-[#686761]">{enr.programme_title} • {enr.batch_name}</p>
                    <p className="text-xs text-[#92918A]">Consent granted • Roll #{enr.roll_number || 'N/A'}</p>
                  </div>
                  <span className="text-xs font-medium px-2.5 py-1 rounded bg-[#EEECE6] text-[#252525]">
                    {enr.attendance_percentage}% Attendance
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Award className="w-4 h-4" /> Institute Certificates
          </h2>
          {(myInstitutes.certificates || []).length === 0 ? (
            <p className="text-sm text-[#92918A]">No institute certificates issued yet.</p>
          ) : (
            <div className="space-y-2">
              {myInstitutes.certificates.map((cert: any) => (
                <div key={cert.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#252525]">{cert.certificate_title}</p>
                    <p className="text-xs text-[#686761] font-mono">Code: {cert.verification_code}</p>
                  </div>
                  <a
                    href={`/?cert=${encodeURIComponent(cert.verification_code)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1 rounded border border-[#E2E0D9] bg-white text-xs text-[#252525] hover:bg-[#EAE8E1]"
                  >
                    Public Verify
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const PublicCertificateVerifyView: React.FC<{ verificationCode: string; onClose: () => void }> = ({
  verificationCode,
  onClose,
}) => {
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .publicVerifyCertificate(verificationCode)
      .then(setResult)
      .catch((e) => setError(e?.message || 'Certificate not found'));
  }, [verificationCode]);

  return (
    <div className="min-h-screen bg-[#F5F3EE] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#E2E0D9] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E0D9] pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#252525]" />
            <h1 className="text-lg font-bold text-[#252525]">SkillGen Certificate Verification</h1>
          </div>
          <button onClick={onClose} className="text-xs px-3 py-1 rounded border border-[#E2E0D9] text-[#252525]">
            Back to SkillGen
          </button>
        </div>
        {error ? (
          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#92918A] text-sm text-[#252525]">{error}</div>
        ) : !result ? (
          <p className="text-sm text-[#686761]">Verifying certificate {verificationCode}...</p>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
              <span className="font-semibold text-[#252525]">Verification Status</span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#252525] text-white text-xs">
                {result.valid ? 'VALID & ACTIVE' : 'REVOKED'}
              </span>
            </div>
            <div><span className="text-[#686761]">Certificate:</span> <strong className="text-[#252525]">{result.certificate_title}</strong></div>
            <div><span className="text-[#686761]">Recipient:</span> <strong className="text-[#252525]">{result.student_name}</strong></div>
            <div><span className="text-[#686761]">Issuing Institute:</span> <strong className="text-[#252525]">{result.institute_name}</strong></div>
            {result.programme_title && <div><span className="text-[#686761]">Programme:</span> <strong className="text-[#252525]">{result.programme_title}</strong></div>}
            <div><span className="text-[#686761]">Code:</span> <code className="font-mono text-[#252525]">{result.verification_code}</code></div>
            {result.skills_certified?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {result.skills_certified.map((sk: string) => (
                  <span key={sk} className="px-2 py-0.5 rounded bg-[#EEECE6] text-xs text-[#252525]">{sk}</span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
