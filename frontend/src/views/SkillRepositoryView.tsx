import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, FileCheck2, History, ShieldAlert, Sparkles } from 'lucide-react';
import { api } from '../services/api';

export const SkillRepositoryView: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [selectedSkill, setSelectedSkill] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [correctionForm, setCorrectionForm] = useState({ requested_level: 'Intermediate', reason: '', supporting_url: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSkills = async () => {
    setLoading(true);
    try {
      const res = await api.getMySkills();
      setData(res);
    } catch (e: any) {
      setError(e?.message || 'Failed to load skill repository');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSkills();
  }, []);

  const openSkillDetail = async (skillId: string) => {
    try {
      const detail = await api.getMySkillDetail(skillId);
      setSelectedSkill(detail);
      setCorrectionForm({ requested_level: detail.proficiency_level || 'Intermediate', reason: '', supporting_url: '' });
    } catch (e: any) {
      setError(e?.message || 'Failed to load skill evidence');
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSkill) return;
    try {
      await api.submitSkillCorrectionRequest({
        student_skill_id: selectedSkill.id,
        requested_level: correctionForm.requested_level,
        reason: correctionForm.reason,
        supporting_url: correctionForm.supporting_url || undefined,
      });
      setNotice('Correction request submitted for trainer/institute review');
      setError(null);
      openSkillDetail(selectedSkill.id);
    } catch (e: any) {
      setError(e?.message || 'Failed to submit correction request');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-[#686761]">Loading Central Skill Repository...</div>;
  }

  const summary = data?.summary || {};
  const categories = data?.categories || {};

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#252525]">Central Skill Repository</h1>
            <p className="text-sm text-[#686761]">
              Evidence-backed proficiency tracked across courses, quizzes, institute assessments, and certificates
            </p>
          </div>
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

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-4">
          <p className="text-xs text-[#686761]">Tracked Skills</p>
          <p className="text-2xl font-bold text-[#252525] mt-1">{summary.total_skills ?? 0}</p>
        </div>
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-4">
          <p className="text-xs text-[#686761]">Verified Skills</p>
          <p className="text-2xl font-bold text-[#252525] mt-1">{summary.verified_skills ?? 0}</p>
        </div>
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-4">
          <p className="text-xs text-[#686761]">Average Score</p>
          <p className="text-2xl font-bold text-[#252525] mt-1">{summary.average_score ?? 0}%</p>
        </div>
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-4">
          <p className="text-xs text-[#686761]">Advanced / Expert</p>
          <p className="text-2xl font-bold text-[#252525] mt-1">
            {(summary.proficiency_breakdown?.Advanced || 0) + (summary.proficiency_breakdown?.Expert || 0)}
          </p>
        </div>
      </div>

      {Object.keys(categories).length === 0 ? (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-8 text-center">
          <Award className="w-8 h-8 text-[#92918A] mx-auto mb-2" />
          <p className="text-sm font-medium text-[#252525]">No skill evidence recorded yet</p>
          <p className="text-xs text-[#686761] mt-1">
            Complete courses, pass quizzes, or complete institute assessments to build your verified skill profile.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            {Object.entries(categories).map(([cat, items]: [string, any]) => (
              <div key={cat} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
                <h2 className="text-base font-semibold text-[#252525]">{cat}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map((skill: any) => (
                    <button
                      key={skill.id}
                      onClick={() => openSkillDetail(skill.id)}
                      className={`text-left p-4 rounded-xl border transition-colors ${
                        selectedSkill?.id === skill.id
                          ? 'bg-[#EEECE6] border-[#252525]'
                          : 'bg-[#FAF9F6] border-[#E2E0D9] hover:bg-[#EAE8E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#252525]">{skill.skill_name}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-white border border-[#E2E0D9] text-[#252525]">
                          {skill.proficiency_level}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-[#E2E0D9] overflow-hidden">
                        <div className="h-full bg-[#252525]" style={{ width: `${Math.min(100, skill.score || 0)}%` }} />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-[#686761]">
                        <span>Score: {skill.score}% • {skill.evidence_count} evidence</span>
                        <span>{skill.verification_status.replace('_', ' ')}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Evidence & Correction Panel */}
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-4 h-fit">
            {!selectedSkill ? (
              <div className="text-center py-8 text-sm text-[#686761]">
                Select any skill card to inspect its verified evidence, assessment history, or request a correction.
              </div>
            ) : (
              <>
                <div className="border-b border-[#E2E0D9] pb-3">
                  <h3 className="text-base font-bold text-[#252525]">{selectedSkill.skill_name}</h3>
                  <p className="text-xs text-[#686761] mt-0.5">
                    {selectedSkill.proficiency_level} ({selectedSkill.score}%) • {selectedSkill.verification_status.replace('_', ' ')}
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#686761] flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5" /> Evidence ({selectedSkill.evidence_items?.length || 0})
                  </h4>
                  {(selectedSkill.evidence_items || []).map((ev: any) => (
                    <div key={ev.id} className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs">
                      <div className="font-medium text-[#252525]">{ev.source_title}</div>
                      <div className="text-[#686761] mt-0.5">
                        {ev.source_type.replace('_', ' ')} • Score: {ev.score_awarded ?? 'N/A'} {ev.is_verified ? '• Verified' : ''}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#686761] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" /> Assessment History
                  </h4>
                  {(selectedSkill.history_items || []).slice(0, 4).map((h: any) => (
                    <div key={h.id} className="p-2 rounded bg-[#FAF9F6] border border-[#E2E0D9] text-xs text-[#686761]">
                      <span className="font-medium text-[#252525]">
                        {h.previous_level ? `${h.previous_level} → ` : ''}{h.new_level}
                      </span>{' '}
                      ({h.new_score}%) — {h.trigger_source}
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSubmitCorrection} className="pt-3 border-t border-[#E2E0D9] space-y-2.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#686761] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" /> Request Skill Correction
                  </h4>
                  <select
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    value={correctionForm.requested_level}
                    onChange={(e) => setCorrectionForm({ ...correctionForm, requested_level: e.target.value })}
                  >
                    <option value="Basic">Basic</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert">Expert</option>
                  </select>
                  <textarea
                    required
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    placeholder="Explain why your skill level should be reviewed..."
                    value={correctionForm.reason}
                    onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
                  />
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    placeholder="Supporting URL (optional)"
                    value={correctionForm.supporting_url}
                    onChange={(e) => setCorrectionForm({ ...correctionForm, supporting_url: e.target.value })}
                  />
                  <button type="submit" className="w-full py-2 rounded-lg bg-[#252525] text-white text-xs font-medium">
                    Submit for Trainer Review
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
